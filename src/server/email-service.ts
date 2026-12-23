import { formatMoney } from '@/data/payment-countries';

type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

type Person = {
  name?: string | null;
  email: string;
};

type Money = {
  amount: number;
  currency?: string;
};

const brand = {
  name: 'Kreya',
  coral: '#F5654D',
  green: '#0F3D35',
  canvas: '#FBF8F1',
};

function emailProvider() {
  return (process.env.EMAIL_PROVIDER ?? 'demo').trim().toLowerCase();
}

function appBaseUrl() {
  return (process.env.EMAIL_PUBLIC_BASE_URL ?? process.env.PAYMENTS_PUBLIC_BASE_URL ?? process.env.EXPO_PUBLIC_API_URL ?? 'https://kreya.app').replace(/\/$/, '');
}

function sender() {
  return process.env.EMAIL_FROM || 'Kreya <no-reply@kreya.app>';
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function button(label: string, href: string) {
  return `<a href="${escapeHtml(href)}" style="display:inline-block;background:${brand.coral};color:#fff;text-decoration:none;font-weight:800;border-radius:16px;padding:14px 20px">${escapeHtml(label)}</a>`;
}

function shell(title: string, content: string) {
  return `
    <div style="margin:0;padding:28px;background:${brand.canvas};font-family:Inter,Arial,sans-serif;color:${brand.green}">
      <div style="max-width:620px;margin:0 auto;background:#fff;border-radius:24px;padding:28px;border:1px solid #E9E0D2">
        <div style="font-size:28px;font-weight:900;color:${brand.coral};margin-bottom:20px">Kreya</div>
        <h1 style="font-size:24px;line-height:1.2;margin:0 0 16px;color:${brand.green}">${escapeHtml(title)}</h1>
        <div style="font-size:16px;line-height:1.65;color:#35534D">${content}</div>
        <p style="margin-top:28px;font-size:12px;line-height:1.5;color:#6C7B76">Si tu n’es pas à l’origine de cette action, tu peux ignorer ce message. Aucun secret Kreya ne te sera demandé par email.</p>
      </div>
    </div>
  `;
}

async function postJson(url: string, headers: Record<string, string>, body: unknown) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const details = await response.text().catch(() => '');
    throw new Error(`Email provider error ${response.status}: ${details.slice(0, 300)}`);
  }
}

export async function sendTransactionalEmail(message: EmailMessage) {
  const provider = emailProvider();
  if (provider === 'disabled') return { sent: false, provider };

  if (provider === 'demo') {
    console.info('[email:demo]', { to: message.to, subject: message.subject });
    return { sent: false, provider };
  }

  if (provider === 'resend') {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new Error('RESEND_API_KEY manquant.');
    await postJson('https://api.resend.com/emails', {
      Authorization: `Bearer ${apiKey}`,
    }, {
      from: sender(),
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
      ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
    });
    return { sent: true, provider };
  }

  if (provider === 'generic_http') {
    const endpoint = process.env.EMAIL_HTTP_ENDPOINT;
    if (!endpoint) throw new Error('EMAIL_HTTP_ENDPOINT manquant.');
    await postJson(endpoint, {
      ...(process.env.EMAIL_HTTP_API_KEY ? { Authorization: `Bearer ${process.env.EMAIL_HTTP_API_KEY}` } : {}),
    }, {
      from: sender(),
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      replyTo: process.env.EMAIL_REPLY_TO || undefined,
    });
    return { sent: true, provider };
  }

  throw new Error(`EMAIL_PROVIDER non supporté: ${provider}`);
}

async function safeSend(message: EmailMessage) {
  try {
    await sendTransactionalEmail(message);
  } catch (error) {
    console.error('Email delivery failed', error);
  }
}

export function verificationUrl(token: string) {
  return `${appBaseUrl()}/verify-email?token=${encodeURIComponent(token)}`;
}

export function resetPasswordUrl(token: string) {
  return `${appBaseUrl()}/reset-password?token=${encodeURIComponent(token)}`;
}

export async function sendEmailVerificationEmail(user: Person, token: string) {
  const url = verificationUrl(token);
  await safeSend({
    to: user.email,
    subject: 'Vérifie ton email Kreya',
    text: `Bonjour ${user.name ?? ''}, vérifie ton email Kreya avec ce lien : ${url}`,
    html: shell('Vérifie ton email Kreya', `<p>Bonjour ${escapeHtml(user.name ?? 'créateur')},</p><p>Confirme ton adresse email pour sécuriser ton compte et recevoir les notifications importantes.</p><p>${button('Vérifier mon email', url)}</p>`),
  });
}

export async function sendPasswordResetEmail(user: Person, token: string) {
  const url = resetPasswordUrl(token);
  await safeSend({
    to: user.email,
    subject: 'Réinitialise ton mot de passe Kreya',
    text: `Bonjour ${user.name ?? ''}, réinitialise ton mot de passe avec ce lien valable 30 minutes : ${url}`,
    html: shell('Réinitialise ton mot de passe', `<p>Bonjour ${escapeHtml(user.name ?? '')},</p><p>Ce lien est valable 30 minutes.</p><p>${button('Choisir un nouveau mot de passe', url)}</p>`),
  });
}

export async function sendPurchaseConfirmationEmail(input: {
  buyer: Person;
  itemTitle: string;
  itemType: string;
  orderReference?: string;
  money: Money;
}) {
  const paths: Record<string, string> = { course: 'my-courses', live: 'my-lives', community: 'communities' };
  const libraryUrl = `${appBaseUrl()}/${paths[input.itemType] ?? 'library'}`;
  await safeSend({
    to: input.buyer.email,
    subject: `Ton achat Kreya est confirmé`,
    text: `Ton achat "${input.itemTitle}" est confirmé. Montant : ${formatMoney(input.money.amount, input.money.currency)}. Référence : ${input.orderReference ?? 'N/A'}.`,
    html: shell('Achat confirmé', `<p>Ton achat <strong>${escapeHtml(input.itemTitle)}</strong> est confirmé.</p><p>Montant : <strong>${formatMoney(input.money.amount, input.money.currency)}</strong><br>Référence : ${escapeHtml(input.orderReference ?? 'N/A')}</p><p>${button('Accéder à mon contenu', libraryUrl)}</p>`),
  });
}

export async function sendCreatorSaleEmail(input: {
  creator: Person;
  itemTitle: string;
  creatorNet: number;
  currency?: string;
}) {
  await safeSend({
    to: input.creator.email,
    subject: 'Nouvelle vente sur Kreya',
    text: `Bonne nouvelle : "${input.itemTitle}" vient d’être vendu. Net créateur : ${formatMoney(input.creatorNet, input.currency)}.`,
    html: shell('Nouvelle vente', `<p>Bonne nouvelle : <strong>${escapeHtml(input.itemTitle)}</strong> vient d’être vendu.</p><p>Net ajouté au wallet : <strong>${formatMoney(input.creatorNet, input.currency)}</strong>.</p>`),
  });
}

export async function sendWithdrawalRequestedEmail(input: { creator: Person; money: Money; method: string }) {
  await safeSend({
    to: input.creator.email,
    subject: 'Demande de retrait reçue',
    text: `Ta demande de retrait de ${formatMoney(input.money.amount, input.money.currency)} via ${input.method} est en attente de validation.`,
    html: shell('Demande de retrait reçue', `<p>Ta demande de retrait de <strong>${formatMoney(input.money.amount, input.money.currency)}</strong> via ${escapeHtml(input.method)} est en attente de validation admin.</p>`),
  });
}

export async function sendWithdrawalStatusEmail(input: {
  creator: Person;
  money: Money;
  status: 'approved' | 'rejected' | 'paid';
  reason?: string;
}) {
  const labels = {
    approved: 'approuvée',
    rejected: 'refusée',
    paid: 'payée',
  };
  const title = { approved: 'Retrait approuvé', rejected: 'Retrait refusé', paid: 'Retrait payé' }[input.status];
  await safeSend({
    to: input.creator.email,
    subject: title,
    text: `Ta demande de retrait de ${formatMoney(input.money.amount, input.money.currency)} est ${labels[input.status]}.${input.reason ? ` Raison : ${input.reason}` : ''}`,
    html: shell(title, `<p>Ta demande de retrait de <strong>${formatMoney(input.money.amount, input.money.currency)}</strong> est <strong>${labels[input.status]}</strong>.</p>${input.reason ? `<p>Raison : ${escapeHtml(input.reason)}</p>` : ''}`),
  });
}

export async function sendAdminWithdrawalEmail(input: {
  adminEmails: string[];
  creator: Person;
  money: Money;
  method: string;
}) {
  await Promise.all(input.adminEmails.map((to) => safeSend({
    to,
    subject: 'Nouvelle demande de retrait Kreya',
    text: `${input.creator.name ?? input.creator.email} demande ${formatMoney(input.money.amount, input.money.currency)} via ${input.method}.`,
    html: shell('Nouvelle demande de retrait', `<p><strong>${escapeHtml(input.creator.name ?? input.creator.email)}</strong> demande <strong>${formatMoney(input.money.amount, input.money.currency)}</strong> via ${escapeHtml(input.method)}.</p>`),
  })));
}
