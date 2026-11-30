import { ObjectId, type Collection } from 'mongodb';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { signEditorToken } from '../src/editor-auth.js';
import type { PostDocument } from '../src/posts.js';

const editorSecret = 'test-editor-secret-0123456789abcdef';
const agentSecret = 'test-agent-secret-0123456789abcdef';
const id = new ObjectId('0123456789abcdef01234567');

function setup(status?: 'draft' | 'published') {
  const posts = new Map(status ? [[id.toHexString(), { status }]] : []);
  const deleteOne = vi.fn(async ({ _id }: { _id: ObjectId }) => ({
    acknowledged: true,
    deletedCount: posts.delete(_id.toHexString()) ? 1 : 0,
  }));
  const collection = { deleteOne } as unknown as Collection<PostDocument>;
  const yoga = createApp(collection, [], {
    secret: editorSecret, adminGithubIds: new Set(['12345']),
  }, { secret: agentSecret });

  async function remove(postId: string, credentials: Record<string, string>) {
    const response = await yoga.fetch('http://localhost/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...credentials },
      body: JSON.stringify({
        query: 'mutation Remove($id: ID!) { deletePost(id: $id) }',
        variables: { id: postId },
      }),
    });
    return response.json();
  }

  return { deleteOne, posts, remove };
}

function editor(githubId = '12345') {
  return { authorization: `Bearer ${signEditorToken(editorSecret, githubId)}` };
}

describe('deletePost', () => {
  it.each(['draft', 'published'] as const)('deletes a %s post for an allow-listed editor', async (status) => {
    const { deleteOne, posts, remove } = setup(status);
    expect(await remove(id.toHexString(), editor())).toEqual({ data: { deletePost: true } });
    expect(deleteOne).toHaveBeenCalledExactlyOnceWith({ _id: id });
    expect(posts.has(id.toHexString())).toBe(false);
  });

  it('returns NOT_FOUND when no post matches', async () => {
    const { deleteOne, remove } = setup();
    expect(await remove(id.toHexString(), editor())).toMatchObject({
      errors: [{ extensions: { code: 'NOT_FOUND' } }],
    });
    expect(deleteOne).toHaveBeenCalledExactlyOnceWith({ _id: id });
  });

  it('rejects an invalid ID before deleting', async () => {
    const { deleteOne, remove } = setup('draft');
    expect(await remove('invalid', editor())).toMatchObject({
      errors: [{ extensions: { code: 'BAD_USER_INPUT' } }],
    });
    expect(deleteOne).not.toHaveBeenCalled();
  });

  it.each([
    ['anonymous callers', {}, 'UNAUTHENTICATED'],
    ['non-allow-listed editors', editor('67890'), 'FORBIDDEN'],
    ['agent-only callers', { 'x-agent-authorization': `Bearer ${agentSecret}` }, 'FORBIDDEN'],
  ] as const)('rejects %s before deleting', async (_label, credentials, code) => {
    const { deleteOne, remove } = setup('draft');
    expect(await remove(id.toHexString(), credentials)).toMatchObject({
      errors: [{ extensions: { code } }],
    });
    expect(deleteOne).not.toHaveBeenCalled();
  });
});
