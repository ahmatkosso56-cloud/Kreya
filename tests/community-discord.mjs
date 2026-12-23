// Communautés façon Discord : salons, réactions emoji, membres et rôles.
// Exécuté par tests/run.mjs sur la base locale en mémoire.
import assert from 'node:assert/strict';

import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL;
if (!process.env.DATABASE_URL?.includes('kreya-local.test')) throw new Error('Ce scénario ne s’exécute que sur la base locale : lance « npm run test:api ».');
const sql = neon(process.env.DATABASE_URL);
const PASSWORD = 'Kreya-test-2026';
let counter = 0;

async function request(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(`${api}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, data: await response.json().catch(() => null) };
}
async function expectStatus(status, path, options) {
  const result = await request(path, options);
  assert.equal(result.status, status, `${options?.method ?? 'GET'} ${path} → ${result.status} ${JSON.stringify(result.data)}`);
  return result.data;
}
async function register(role, name) {
  counter += 1;
  const session = await expectStatus(201, '/v1/auth/register', { method: 'POST', body: { name: `Test ${name} ${counter}`, email: `discord-${name}-${Date.now()}-${counter}@example.com`, password: PASSWORD, role } });
  return { id: session.user.id, name: `Test ${name} ${counter}`, token: session.accessToken };
}

async function setup() {
  const owner = await register('creator', 'proprio');
  const alice = await register('client', 'alice');
  const bob = await register('client', 'bob');
  const { group } = await expectStatus(201, '/v1/groups', { method: 'POST', token: owner.token, body: { name: 'Serveur des créatrices', description: 'Un groupe public pour les tests.', visibility: 'public' } });
  for (const user of [alice, bob]) await expectStatus(200, `/v1/groups/${group.id}/join`, { method: 'POST', token: user.token });
  const view = async (user) => (await expectStatus(200, `/v1/groups/${group.id}`, { token: user.token })).group;
  return { owner, alice, bob, group, view };
}

const scenarios = {
  async 'salons : création, annonces réservées à l’équipe, suppression'() {
    const { owner, alice, bob, group, view } = await setup();
    const channels = `/v1/groups/${group.id}/channels`;
    assert.equal((await request(channels, { method: 'POST', token: alice.token, body: { name: 'pub' } })).status, 403, 'un membre ne crée pas de salon');
    const { channel: announcements } = await expectStatus(201, channels, { method: 'POST', token: owner.token, body: { name: 'Annonces', emoji: '📣', staffOnly: true } });
    assert.equal(announcements.name, 'annonces', 'nom en minuscules');
    const { channel: questions } = await expectStatus(201, channels, { method: 'POST', token: owner.token, body: { name: 'Questions du jour', emoji: '❓' } });
    assert.equal(questions.name, 'questions-du-jour');
    assert.equal((await request(channels, { method: 'POST', token: owner.token, body: { name: 'ANNONCES' } })).data.code, 'CHANNEL_EXISTS');
    assert.equal((await request(channels, { method: 'POST', token: owner.token, body: { name: 'général' } })).data.code, 'CHANNEL_EXISTS');
    assert.equal((await request(channels, { method: 'POST', token: owner.token, body: { name: 'x' } })).data.code, 'INVALID_CHANNEL_NAME');

    const posts = `/v1/groups/${group.id}/posts`;
    assert.equal((await request(posts, { method: 'POST', token: alice.token, body: { content: 'Je peux annoncer ?', channelId: announcements.id } })).data.code, 'STAFF_ONLY_CHANNEL');
    await expectStatus(201, posts, { method: 'POST', token: owner.token, body: { content: 'Live vendredi à 19 h !', channelId: announcements.id } });
    const { post: question } = await expectStatus(201, posts, { method: 'POST', token: alice.token, body: { content: 'Comment fixer mon prix ?', channelId: questions.id } });
    assert.equal(question.channelId, questions.id);
    const { post: general } = await expectStatus(201, posts, { method: 'POST', token: bob.token, body: { content: 'Bonjour tout le monde' } });
    assert.equal(general.channelId, null, 'sans salon : général');
    const fake = '00000000-0000-4000-8000-000000000000';
    assert.equal((await request(posts, { method: 'POST', token: bob.token, body: { content: 'Ailleurs', channelId: fake } })).data.code, 'CHANNEL_NOT_FOUND');

    const seen = await view(bob);
    assert.deepEqual(seen.channels.map((item) => [item.name, item.emoji, item.staffOnly]), [['annonces', '📣', true], ['questions-du-jour', '❓', false]]);
    assert.equal(seen.myRole, 'member');
    assert.equal((await view(owner)).myRole, 'owner');

    // Un modérateur gère les salons ; supprimer un salon renvoie ses messages dans « général ».
    await expectStatus(200, `/v1/groups/${group.id}/members/${alice.id}`, { method: 'PATCH', token: owner.token, body: { role: 'moderator' } });
    assert.equal((await view(alice)).myRole, 'moderator');
    await expectStatus(201, posts, { method: 'POST', token: alice.token, body: { content: 'Règles mises à jour.', channelId: announcements.id } });
    await expectStatus(200, `${channels}/${questions.id}`, { method: 'DELETE', token: alice.token });
    const after = await view(bob);
    assert.equal(after.channels.length, 1);
    assert.equal(after.posts.find((item) => item.id === question.id).channelId, null);
    assert.equal((await request(`${channels}/${announcements.id}`, { method: 'DELETE', token: bob.token })).status, 403);

    // La liste n’envoie qu’un aperçu ; la page du groupe, ses derniers messages.
    const listed = (await expectStatus(200, '/v1/groups', { token: bob.token })).groups.find((item) => item.id === group.id);
    assert.deepEqual([listed.posts.length, listed.postCount, listed.detailed], [3, 4, false]);
    assert.deepEqual([after.posts.length, after.postCount, after.detailed], [4, 4, true]);
    assert.equal((await request('/v1/groups/00000000-0000-4000-8000-000000000000')).status, 404);
  },

  async 'réactions emoji : ajout, retrait, plusieurs membres'() {
    const { owner, alice, bob, group, view } = await setup();
    const { post } = await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: owner.token, body: { content: 'Qui vient au live ?' } });
    const react = (user, emoji) => request(`/v1/groups/${group.id}/posts/${post.id}/reactions`, { method: 'POST', token: user.token, body: { emoji } });
    assert.deepEqual((await react(alice, '🔥')).data.reactions, [{ emoji: '🔥', userIds: [alice.id] }]);
    await react(bob, '🔥');
    const { data } = await react(bob, '🎉');
    assert.deepEqual(data.reactions, [{ emoji: '🔥', userIds: [alice.id, bob.id] }, { emoji: '🎉', userIds: [bob.id] }]);
    assert.deepEqual((await react(alice, '🔥')).data.reactions, [{ emoji: '🔥', userIds: [bob.id] }, { emoji: '🎉', userIds: [bob.id] }], 'deuxième clic : retirée');
    assert.equal((await react(alice, '💩')).data.code, 'INVALID_REACTION');
    const outsider = await register('client', 'dehors');
    assert.equal((await react(outsider, '👍')).status, 403, 'il faut être membre');
    assert.equal((await view(bob)).posts.find((item) => item.id === post.id).reactions.length, 2);
  },

  async 'membres : liste par rôle, modérateurs, exclusion'() {
    const { owner, alice, bob, group, view } = await setup();
    const carol = await register('client', 'carol');
    await expectStatus(200, `/v1/groups/${group.id}/join`, { method: 'POST', token: carol.token });
    await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: bob.token, body: { content: 'Ma première vente !' } });
    const members = `/v1/groups/${group.id}/members`;
    assert.equal((await request(`${members}/${alice.id}`, { method: 'PATCH', token: bob.token, body: { role: 'moderator' } })).data.code, 'OWNER_REQUIRED');
    await expectStatus(200, `${members}/${alice.id}`, { method: 'PATCH', token: owner.token, body: { role: 'moderator' } });
    assert.equal((await request(`${members}/${owner.id}`, { method: 'PATCH', token: owner.token, body: { role: 'member' } })).data.code, 'OWNER_ROLE_LOCKED');

    const { members: list } = await expectStatus(200, members, { token: carol.token });
    assert.deepEqual(list.map((item) => [item.name, item.role]), [[owner.name, 'owner'], [alice.name, 'moderator'], [bob.name, 'member'], [carol.name, 'member']], 'rôle, puis points');
    assert.equal(list[2].totalPoints, 2);

    // Un modérateur retire un membre, pas un autre modérateur ni le propriétaire.
    await expectStatus(200, `${members}/${carol.id}`, { method: 'DELETE', token: alice.token });
    assert.equal((await view(carol)).memberIds.includes(carol.id), false);
    assert.equal((await request(`${members}/${owner.id}`, { method: 'DELETE', token: alice.token })).data.code, 'OWNER_PROTECTED');
    await expectStatus(200, `${members}/${alice.id}`, { method: 'PATCH', token: owner.token, body: { role: 'member' } });
    assert.equal((await request(`${members}/${bob.id}`, { method: 'DELETE', token: alice.token })).status, 403, 'redevenue membre, elle ne modère plus');
    await expectStatus(200, `${members}/${alice.id}`, { method: 'DELETE', token: owner.token });
    assert.equal((await request(members, { token: alice.token })).status, 200, 'groupe public : la liste reste visible');
  },

  async 'messages modifiés, bannissement, annonces notifiées'() {
    const { owner, alice, bob, group, view } = await setup();
    const posts = `/v1/groups/${group.id}/posts`;
    const { post } = await expectStatus(201, posts, { method: 'POST', token: alice.token, body: { content: 'Je vend des bijou' } });
    const edit = (user, content) => request(`${posts}/${post.id}`, { method: 'PATCH', token: user.token, body: { content } });
    assert.equal((await edit(bob, 'Piraté')).data.code, 'AUTHOR_ONLY');
    assert.equal((await edit(owner, 'Modéré')).data.code, 'AUTHOR_ONLY', 'l’équipe supprime, elle ne réécrit pas');
    assert.equal((await edit(alice, 'x')).data.code, 'INVALID_CONTENT');
    const edited = (await edit(alice, 'Je vends des bijoux')).data.post;
    assert.equal(edited.content, 'Je vends des bijoux');
    const seen = (await view(bob)).posts.find((item) => item.id === post.id);
    assert.equal(seen.content, 'Je vends des bijoux');
    assert.ok(seen.editedAt, 'marqué comme modifié');
    await expectStatus(200, `${posts}/${post.id}`, { method: 'PATCH', token: owner.token, body: { pinned: true } });

    // Bannir : retirée, et ne peut plus revenir tant que le bannissement n’est pas levé.
    const members = `/v1/groups/${group.id}/members`;
    await expectStatus(200, `${members}/${bob.id}?ban=1`, { method: 'DELETE', token: owner.token });
    assert.equal((await request(`/v1/groups/${group.id}/join`, { method: 'POST', token: bob.token })).data.code, 'BANNED');
    assert.equal((await request(`/v1/groups/${group.id}/bans`, { token: alice.token })).status, 403, 'liste réservée à l’équipe');
    const { bans } = await expectStatus(200, `/v1/groups/${group.id}/bans`, { token: owner.token });
    assert.deepEqual(bans.map((item) => item.name), [bob.name]);
    await expectStatus(200, `/v1/groups/${group.id}/bans/${bob.id}`, { method: 'DELETE', token: owner.token });
    await expectStatus(200, `/v1/groups/${group.id}/join`, { method: 'POST', token: bob.token });

    // Un message dans un salon d’annonces prévient tous les membres, sauf l’auteur.
    const { channel } = await expectStatus(201, `/v1/groups/${group.id}/channels`, { method: 'POST', token: owner.token, body: { name: 'annonces', emoji: '📣', staffOnly: true } });
    await expectStatus(201, posts, { method: 'POST', token: owner.token, body: { content: 'Live vendredi à 19 h', channelId: channel.id } });
    await expectStatus(201, posts, { method: 'POST', token: owner.token, body: { content: 'Message ordinaire' } });
    const count = async (user) => (await sql`SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = ${user.id} AND title LIKE ${'📣 Annonce%'}`)[0].count;
    assert.deepEqual([await count(alice), await count(bob), await count(owner)], [1, 1, 0]);
  },

  async 'visiteur sans compte : groupes publics lisibles, privés fermés'() {
    const { owner, alice, group } = await setup();
    await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: alice.token, body: { content: 'Message public' } });
    const { group: secret } = await expectStatus(201, '/v1/groups', { method: 'POST', token: owner.token, body: { name: 'Cercle privé', description: 'Réservé aux membres acceptés.', visibility: 'private' } });
    await expectStatus(201, `/v1/groups/${secret.id}/posts`, { method: 'POST', token: owner.token, body: { content: 'Message secret' } });

    const { groups } = await expectStatus(200, '/v1/groups');
    const open = groups.find((item) => item.id === group.id);
    const closed = groups.find((item) => item.id === secret.id);
    assert.equal(open.posts[0].content, 'Message public');
    assert.equal(open.myRole, null);
    assert.ok(closed, 'le groupe privé apparaît dans l’annuaire');
    assert.equal(closed.posts.length, 0, 'sans ses messages');
    assert.equal((await expectStatus(200, `/v1/groups/${group.id}/leaderboard?period=all`)).leaderboard.me, null);
    assert.equal((await expectStatus(200, `/v1/groups/${group.id}/members`)).members.length, 3);
    assert.equal((await request(`/v1/groups/${secret.id}/leaderboard`)).status, 403);
    assert.equal((await request(`/v1/groups/${secret.id}/members`)).status, 403);
    assert.equal((await request(`/v1/groups/${group.id}/posts`, { method: 'POST', body: { content: 'Anonyme' } })).status, 401, 'écrire demande un compte');
    assert.equal((await request(`/v1/groups/${group.id}/lives`)).status, 401, 'l’agenda reste réservé');
  },

  async 'messages plus anciens : par pages, sans les épinglés'() {
    const { owner, alice, group, view } = await setup();
    await sql`INSERT INTO community_posts (group_id, author_id, content, created_at)
      SELECT ${group.id}, ${alice.id}, 'Message ' || n, now() - n * interval '1 minute' FROM generate_series(1, 210) AS n`;
    const { post: pinned } = await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: owner.token, body: { content: 'Règles du groupe' } });
    await expectStatus(200, `/v1/groups/${group.id}/posts/${pinned.id}`, { method: 'PATCH', token: owner.token, body: { pinned: true } });
    const first = await view(alice);
    assert.deepEqual([first.posts.length, first.postCount, first.posts[0].content], [200, 211, 'Règles du groupe']);
    const oldest = first.posts[first.posts.length - 1];
    assert.equal(oldest.content, 'Message 199');
    const page = await expectStatus(200, `/v1/groups/${group.id}/posts?before=${encodeURIComponent(oldest.createdAt)}`);
    assert.deepEqual(page.posts.map((item) => item.content), Array.from({ length: 11 }, (_, index) => `Message ${200 + index}`));
    assert.equal(page.hasMore, false);
    const middle = await expectStatus(200, `/v1/groups/${group.id}/posts?before=${encodeURIComponent(first.posts[100].createdAt)}`, { token: alice.token });
    assert.deepEqual([middle.posts.length, middle.hasMore, middle.posts[0].content], [50, true, 'Message 101']);
    assert.equal((await request(`/v1/groups/${group.id}/posts?before=hier`)).data.code, 'INVALID_CURSOR');
  },
  async 'mentions : membres cités, prévenus une fois, intrus ignorés'() {
    const { owner, alice, bob, group, view } = await setup();
    const outsider = await register('client', 'dehors');
    const mentionNotes = async (user) => (await sql`SELECT title, route FROM notifications WHERE user_id = ${user.id} AND title ILIKE '%te mentionne%'`);
    const content = `Bravo @${alice.name} ! Et merci @${outsider.name} et @${owner.name}`;
    // Alice et l’animateur sont membres ; l’intrus n’est pas dans le groupe ; l’auteur ne se cite pas lui-même.
    const { post } = await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: bob.token, body: { content, mentions: [alice.id, outsider.id, owner.id, bob.id, 'pas-un-id'] } });
    assert.deepEqual(post.mentions.map((item) => item.userId).sort(), [alice.id, owner.id].sort());
    assert.equal((await mentionNotes(alice)).length, 1);
    assert.equal((await mentionNotes(alice))[0].route, `/post/${post.id}?groupId=${group.id}`, 'la notification ouvre le message');
    assert.equal((await mentionNotes(outsider)).length, 0);
    assert.equal((await mentionNotes(bob)).length, 0);

    // Une mention dont le nom n’est pas dans le texte est ignorée.
    const { post: sneaky } = await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: bob.token, body: { content: 'Message sans nom cité.', mentions: [alice.id] } });
    assert.deepEqual(sneaky.mentions, []);

    const loaded = (await view(alice)).posts.find((item) => item.id === post.id);
    assert.deepEqual(loaded.mentions.map((item) => item.name).sort(), [alice.name, owner.name].sort(), 'le fil renvoie les noms cités');

    // Modifier : seule la personne ajoutée est prévenue.
    const edited = await expectStatus(200, `/v1/groups/${group.id}/posts/${post.id}`, { method: 'PATCH', token: bob.token, body: { content: `${content} — merci aussi @${owner.name}`, mentions: [alice.id, owner.id] } });
    assert.equal(edited.post.mentions.length, 2);
    assert.equal((await mentionNotes(alice)).length, 1, 'Alice n’est pas prévenue deux fois');
    assert.equal((await mentionNotes(owner)).length, 1);
    const { post: plain } = await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: bob.token, body: { content: 'Qui vient au live de ce soir ?' } });
    await expectStatus(200, `/v1/groups/${group.id}/posts/${plain.id}`, { method: 'PATCH', token: bob.token, body: { content: `Qui vient au live de ce soir ? @${alice.name}`, mentions: [alice.id] } });
    assert.equal((await mentionNotes(alice)).length, 2, 'ajoutée par la modification : prévenue');

    // Commentaire : l’auteur du message reçoit seulement « a commenté », la personne citée est prévenue.
    const { comment } = await expectStatus(201, `/v1/groups/${group.id}/posts/${post.id}/comments`, { method: 'POST', token: alice.token, body: { content: `Merci @${bob.name} et @${owner.name} !`, mentions: [bob.id, owner.id] } });
    assert.equal(comment.mentions.length, 2);
    assert.equal((await mentionNotes(bob)).length, 0, 'l’auteur du message n’a pas deux notifications');
    assert.equal((await mentionNotes(owner)).length, 2);
    const commented = await sql`SELECT route FROM notifications WHERE user_id = ${bob.id} AND title ILIKE '%a commenté%'`;
    assert.equal(commented[0].route, `/post/${post.id}?groupId=${group.id}`);
    const reloaded = (await view(owner)).posts.find((item) => item.id === post.id);
    assert.equal(reloaded.comments[0].mentions.length, 2);

    // Annonce : les membres sont déjà prévenus, pas de notification de mention en plus.
    const { channel } = await expectStatus(201, `/v1/groups/${group.id}/channels`, { method: 'POST', token: owner.token, body: { name: 'annonces', emoji: '📣', staffOnly: true } });
    await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: owner.token, body: { content: `Live demain, @${alice.name} tu présentes !`, channelId: channel.id, mentions: [alice.id] } });
    assert.equal((await mentionNotes(alice)).length, 2);
    assert.equal((await sql`SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = ${alice.id} AND title ILIKE '%Annonce%'`)[0].count, 1);

    // « @Nom9 » ne cite pas « Nom ».
    const { post: longer } = await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: bob.token, body: { content: `Salut @${alice.name}9 et @${alice.name}, ça va ?`, mentions: [alice.id] } });
    assert.equal(longer.mentions.length, 1, 'cité une fois, malgré un nom plus long dans le texte');
    const { post: prefix } = await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: bob.token, body: { content: `Salut @${alice.name}9 !`, mentions: [alice.id] } });
    assert.deepEqual(prefix.mentions, [], '« @Nom9 » ne cite pas « Nom »');
  },

  async 'messages privés : qui peut écrire, non lus, notifications, blocage et signalement'() {
    const { owner, alice, bob } = await setup();
    const stranger = await register('client', 'inconnu');
    const notes = async (user) => (await sql`SELECT title, route FROM notifications WHERE user_id = ${user.id} AND title LIKE 'Nouveau message%' ORDER BY created_at`);

    // Un inconnu peut écrire à un créateur, pas à un simple membre.
    assert.equal((await request('/v1/messages', { method: 'POST', token: stranger.token, body: { userId: alice.id, content: 'Salut !' } })).data.code, 'CONTACT_NOT_ALLOWED');
    assert.equal((await request('/v1/messages', { method: 'POST', token: alice.token, body: { userId: alice.id, content: 'Moi' } })).data.code, 'INVALID_RECIPIENT');
    assert.equal((await request('/v1/messages', { method: 'POST', token: alice.token, body: { userId: bob.id, content: '   ' } })).data.code, 'INVALID_MESSAGE');
    const toCreator = await expectStatus(201, '/v1/messages', { method: 'POST', token: stranger.token, body: { userId: owner.id, content: 'Bonjour, ta formation est-elle pour débutants ?' } });

    // Alice et Bob partagent une communauté : ils peuvent s’écrire. Une seule conversation par paire.
    const first = await expectStatus(201, '/v1/messages', { method: 'POST', token: alice.token, body: { userId: bob.id, content: 'Salut Bob, tu vends quoi ?' } });
    const again = await expectStatus(201, '/v1/messages', { method: 'POST', token: alice.token, body: { userId: bob.id, content: 'Tu es là ?' } });
    assert.equal(again.conversationId, first.conversationId);
    assert.equal((await expectStatus(200, `/v1/messages?with=${alice.id}`, { token: bob.token })).conversationId, first.conversationId);
    assert.equal((await notes(bob)).length, 1, 'une seule notification tant que Bob n’a pas lu');
    assert.equal((await notes(bob))[0].route, `/conversation/${first.conversationId}`);

    const inbox = await expectStatus(200, '/v1/messages', { token: bob.token });
    assert.equal(inbox.unreadTotal, 2);
    assert.equal(inbox.conversations[0].other.id, alice.id);
    assert.equal(inbox.conversations[0].lastMessage.content, 'Tu es là ?');

    // Bob lit : plus de non lus, Alice voit « Vu ». Il répond.
    const thread = await expectStatus(200, `/v1/messages/${first.conversationId}`, { token: bob.token });
    assert.deepEqual(thread.messages.map((item) => item.content), ['Salut Bob, tu vends quoi ?', 'Tu es là ?']);
    assert.equal(thread.canReply, true);
    assert.equal((await expectStatus(200, '/v1/messages', { token: bob.token })).unreadTotal, 0);
    await expectStatus(201, `/v1/messages/${first.conversationId}`, { method: 'POST', token: bob.token, body: { content: 'Des bijoux faits main !' } });
    const forAlice = await expectStatus(200, `/v1/messages/${first.conversationId}`, { token: alice.token });
    assert.ok(Date.parse(forAlice.otherReadAt) >= Date.parse(forAlice.messages[1].createdAt), 'Alice voit que Bob a lu');
    assert.equal(forAlice.other.name, bob.name);

    // Personne d’autre n’ouvre la conversation, ni ne signale ses messages.
    await expectStatus(404, `/v1/messages/${first.conversationId}`, { token: stranger.token });
    await expectStatus(404, `/v1/messages/${first.conversationId}`, { method: 'POST', token: stranger.token, body: { content: 'Intrus' } });
    assert.equal((await request('/v1/content-reports', { method: 'POST', token: stranger.token, body: { targetType: 'direct_message', targetId: first.message.id, reason: 'harassment' } })).status, 404);
    assert.equal((await request('/v1/content-reports', { method: 'POST', token: bob.token, body: { targetType: 'direct_message', targetId: first.message.id, reason: 'harassment' } })).status, 201);

    // Le créateur répond à la personne qui lui a écrit, et elle peut continuer.
    await expectStatus(201, `/v1/messages/${toCreator.conversationId}`, { method: 'POST', token: owner.token, body: { content: 'Oui, on part de zéro.' } });
    await expectStatus(201, `/v1/messages/${toCreator.conversationId}`, { method: 'POST', token: stranger.token, body: { content: 'Merci !' } });

    // Bloquer coupe la conversation dans les deux sens et la cache de la boîte de celui qui bloque.
    await expectStatus(200, '/v1/user-blocks', { method: 'POST', token: bob.token, body: { userId: alice.id, blocked: true } });
    assert.equal((await request(`/v1/messages/${first.conversationId}`, { method: 'POST', token: alice.token, body: { content: 'Pourquoi ?' } })).data.code, 'RECIPIENT_BLOCKED');
    assert.equal((await request(`/v1/messages/${first.conversationId}`, { method: 'POST', token: bob.token, body: { content: 'Non.' } })).data.code, 'RECIPIENT_BLOCKED');
    assert.equal((await expectStatus(200, `/v1/messages/${first.conversationId}`, { token: alice.token })).canReply, false);
    assert.equal((await expectStatus(200, '/v1/messages', { token: bob.token })).conversations.length, 0);

    // Pas d’envoi en rafale.
    const spam = await register('client', 'rafale');
    const { conversationId } = await expectStatus(201, '/v1/messages', { method: 'POST', token: spam.token, body: { userId: owner.id, content: 'Message 1' } });
    for (let index = 2; index <= 20; index += 1) await expectStatus(201, `/v1/messages/${conversationId}`, { method: 'POST', token: spam.token, body: { content: `Message ${index}` } });
    assert.equal((await request(`/v1/messages/${conversationId}`, { method: 'POST', token: spam.token, body: { content: 'De trop' } })).status, 429);
    const page = await expectStatus(200, `/v1/messages/${conversationId}`, { token: owner.token });
    assert.equal(page.messages.length, 20);
    assert.equal(page.hasMore, false);
  },
};

let failed = 0;
for (const [name, run] of Object.entries(scenarios)) {
  try { await run(); console.log(`  ✔ ${name}`); }
  catch (error) { failed += 1; console.error(`  ✖ ${name}\n`, error); }
}
if (failed) process.exit(1);
