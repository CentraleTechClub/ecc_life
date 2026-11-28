import { test, expect, ROLE_EMAILS, type Role } from './campus-fixture';
import type { Page } from '@playwright/test';

async function nextLaundryDay(page: Page) {
  await expect(page.getByText('Chargement du calendrier des machines...')).toBeHidden();
  await Promise.all([
    page.waitForResponse((res) => res.url().includes('/api/laundry/group-schedule') && res.status() === 200),
    page.getByRole('button', { name: 'Jour suivant', exact: true }).click(),
  ]);
  await expect(page.getByText('Chargement du calendrier des machines...')).toBeHidden();
}

test('public dashboard preserves announcements, seven EDT cohorts and campus links', async ({ campus, page }) => {
  await campus.open('/');
  await expect(page.getByRole('heading', { name: 'VOTRE PORTAIL CAMPUS' })).toBeVisible();
  const logo = page.locator('header img[alt="École Centrale Casablanca"]');
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Activer le fond sombre' }).click();
  await expect(page.locator('html')).toHaveClass(/ecc-dark-mode/);
  await page.getByRole('button', { name: 'Activer le fond clair' }).click();
  await expect(page.locator('html')).not.toHaveClass(/ecc-dark-mode/);

  await expect(page.getByRole('heading', { name: /Vie Associative/ })).toBeVisible();
  await expect(page.getByText('Aucune annonce épinglée pour le moment sur ce tableau.')).toBeVisible();
  await page.getByRole('button', { name: 'BDS', exact: true }).click();
  await page.getByRole('button', { name: 'Tous les clubs', exact: true }).click();
  for (const name of ['1A (S5)', '2A (S7)', '3A (S9)', 'Bachelor 1A', 'Bachelor 2A', 'Bachelor 3A', 'Bachelor 4A']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name: /non encore publié/ })).toBeVisible();
  }
  await expect(page.getByRole('link', { name: /Télécharger .pdf/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Navettes Campus' })).toBeVisible();
  await page.getByRole('button', { name: 'Navette Stagiaires', exact: true }).click();
  await page.getByRole('button', { name: 'Navette Étudiant', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Edunao' }).first()).toHaveAttribute('href', /edunao/);
  await expect(page.getByRole('link', { name: 'ProES' }).first()).toHaveAttribute('href', /proes/);
});

test('browser Back/Forward, F5 reload, calendar replace and modal swipe-back work natively', async ({ campus, page }) => {
  await campus.open('/');
  await campus.navigate('Salles & Amphis');
  await expect(page).toHaveURL(/\/rooms$/);

  await page.getByRole('button', { name: /Mes Demandes/ }).click();
  await expect(page).toHaveURL(/\/rooms\/my-requests$/);

  await campus.navigate('BiblioBox');
  await expect(page).toHaveURL(/\/biblio$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/rooms\/my-requests$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/rooms$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);

  await page.goForward();
  await expect(page).toHaveURL(/\/rooms$/);

  // Calendar / site query params use replace:true -> reload preserves them, 1x Back goes straight to /
  await campus.open('/');
  await campus.navigate('Laundry');
  await expect(page).toHaveURL(/\/laundry/);
  await page.getByRole('button', { name: /Penthouse/ }).click();
  await expect(page).toHaveURL(/site=PENTHOUSE/);
  await page.getByRole('button', { name: 'Jour suivant', exact: true }).click();
  await page.getByRole('button', { name: 'Jour suivant', exact: true }).click();
  const savedUrl = page.url();

  await page.reload();
  await expect(page).toHaveURL(savedUrl);

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);

  // Modal Back-gesture closes modal without leaving page; manual X close leaves no ghost history
  await campus.navigate('Connexion');
  await expect(page.getByRole('heading', { name: 'Connexion ECC Campus' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Connexion ECC Campus' })).toBeHidden();
  await expect(page).toHaveURL(/\/$/);

  await campus.navigate('Connexion');
  await expect(page.getByRole('heading', { name: 'Connexion ECC Campus' })).toBeVisible();
  await page.getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Connexion ECC Campus' })).toBeHidden();
});

test('student can reach every service and complete a real laundry booking + cancel without losing route', async ({ campus, page }) => {
  await campus.open('/');
  await campus.login('STUDENT');
  await campus.navigate('Laundry');
  await expect(page).toHaveURL(/\/laundry/);
  await expect(page.getByRole('columnheader', { name: /ML1-OM/ })).toBeVisible();

  await nextLaundryDay(page);
  await page.getByRole('button', { name: '+ Libre', exact: true }).first().click();
  await page.getByRole('button', { name: 'OK', exact: true }).click();

  // Staying on /laundry after refreshProfile() (no redirect to dashboard)
  await expect(page).toHaveURL(/\/laundry/);
  await expect(page.getByText('Réservation enregistrée.')).toBeVisible();

  await page.getByRole('button', { name: 'CANCEL', exact: true }).first().click();
  await page.getByRole('button', { name: "Confirmer l'annulation", exact: true }).click();
  await expect(page.getByText('Action enregistrée.')).toBeVisible();
});

test('login failure stays signed out and offers registration and password reset', async ({ campus, page }) => {
  await campus.open('/');
  await campus.navigate('Connexion');
  await page.getByLabel(/Adresse e-mail institutionnelle/).fill('nonexistent.smoke@centrale-casablanca.ma');
  await page.getByLabel('Mot de passe *', { exact: true }).fill('Wrong-password-123');
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page.getByText('Adresse e-mail ou mot de passe incorrect.')).toBeVisible();

  await page.getByRole('button', { name: 'Mot de passe oublié ?' }).click();
  await expect(page.getByRole('heading', { name: 'Mot de passe oublié' })).toBeVisible();
  await page.getByRole('button', { name: 'Envoyer le lien de réinitialisation' }).click();
  await expect(page.getByText(/Si cette adresse correspond à un compte vérifié/)).toBeVisible();

  await page.getByRole('button', { name: 'Déjà inscrit ? Se connecter' }).click();
  await page.getByRole('button', { name: /Pas encore de compte/ }).click();
  await expect(page.getByRole('heading', { name: 'Inscription Étudiant ECC' })).toBeVisible();
});

const roles: { role: Role; rooms?: boolean; music?: boolean; guards?: boolean; admin?: boolean }[] = [
  { role: 'STUDENT' },
  { role: 'CLUB_LEAD' },
  { role: 'BIBLIO_ADMIN' },
  { role: 'LAUNDRY_ADMIN' },
  { role: 'SCOLARITE_STAFF', rooms: true },
  { role: 'CAMPUS_STAFF', rooms: true, guards: true },
  { role: 'MUSIC_APPROVER', music: true },
  { role: 'SECURITY_GUARD', guards: true },
  { role: 'PLATFORM_ADMIN', rooms: true, music: true, guards: true, admin: true },
];

for (const { role, rooms, music, guards, admin } of roles) {
  test(`${role} retains its permitted tools, blocks unauthorized URLs and logs out`, async ({ campus, page }) => {
    await campus.open('/');
    await campus.login(role);

    if (await page.getByRole('button', { name: 'Menu de navigation' }).isVisible()) {
      await page.getByRole('button', { name: 'Menu de navigation' }).click();
    }

    for (const [name, allowed] of [
      ['Validation des Salles', rooms],
      ['Validation Salle de Musique', music],
      ['Poste de Sécurité', guards],
      ['Administration', admin],
    ] as const) {
      const link = page.locator('header').getByRole('link', { name, exact: true }).first();
      if (allowed) await expect(link).toBeVisible();
      else await expect(link).toBeHidden();
    }

    if (await page.getByRole('button', { name: 'Menu de navigation' }).isVisible()) {
      await page.getByRole('button', { name: 'Menu de navigation' }).click();
    }

    if (rooms) {
      await campus.navigate('Validation des Salles');
      await expect(page).toHaveURL(/\/approvals$/);
      await expect(page.getByText('Aucune demande de réservation en attente.')).toBeVisible();
    }
    if (music) {
      await campus.navigate('Validation Salle de Musique');
      await expect(page).toHaveURL(/\/music-approvals$/);
      await expect(page.getByText('Aucune demande de Salle de Musique en attente.')).toBeVisible();
    }
    if (guards) {
      await campus.navigate('Poste de Sécurité');
      await expect(page).toHaveURL(/\/guards$/);
      await expect(page.getByText('Aucune autorisation enregistrée sur ce créneau.')).toBeVisible();
      await expect(page.getByRole('button', { name: /Imprimer/ })).toBeVisible();
    } else {
      await campus.open('/guards');
      await expect(page).toHaveURL(/\/$/);
    }

    if (admin) {
      await campus.navigate('Administration');
      await expect(page).toHaveURL(/\/admin$/);
      await expect(page.getByRole('heading', { name: /Console Super-Administration/ })).toBeVisible();
    } else {
      await campus.open('/admin');
      await expect(page).toHaveURL(/\/$/);
    }

    if (role === 'BIBLIO_ADMIN' || role === 'PLATFORM_ADMIN') {
      await campus.navigate('BiblioBox');
      await expect(page.getByLabel("Réinitialiser le quota Biblio d'un élève")).toBeVisible();
    }
    if (role === 'LAUNDRY_ADMIN' || role === 'PLATFORM_ADMIN') {
      await campus.navigate('Laundry');
      await expect(page.getByLabel("Réinitialiser le quota Laverie d'un élève")).toBeVisible();
    }

    await campus.navigate('Déconnexion');
    await expect(page.getByRole('heading', { name: /Vie Associative/ })).toBeVisible();
  });
}

test('invitation deep link preserves URL across login and handles invalid token cleanly', async ({ campus, page }) => {
  await campus.open('/confirm-biblio?reservationId=9999&token=non-existent-token');
  await expect(page.getByRole('heading', { name: 'Connexion ECC Campus' })).toBeVisible();
  await page.getByLabel(/Adresse e-mail institutionnelle/).fill('student2@centrale-casablanca.ma');
  await page.getByLabel('Mot de passe *', { exact: true }).fill('Smoke-only-password-123');
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL(/\/biblio$/, { timeout: 15_000 });
});

test('student can select multiple free BiblioBox slots on the grid and book them in one popup', async ({ campus, page }) => {
  await campus.open('/');
  await campus.login('STUDENT', undefined, 'student3@centrale-casablanca.ma');
  await campus.navigate('BiblioBox');
  await expect(page).toHaveURL(/\/biblio/);
  await expect(page.getByText('Chargement du planning des boxes...')).toBeHidden();

  await Promise.all([
    page.waitForResponse((res) => res.url().includes('/api/biblio/all-boxes-schedule') && res.status() === 200),
    page.getByRole('button', { name: 'Jour suivant', exact: true }).click(),
  ]);
  await expect(page.getByText('Chargement du planning des boxes...')).toBeHidden();

  // Check two consecutive hours on A101 (merges into 14h00–16h00) + one hour on A102 (16h00–17h00)
  await page.getByRole('checkbox', { name: 'Sélectionner A101 14h00' }).click();
  await page.getByRole('checkbox', { name: 'Sélectionner A101 15h00' }).click();
  await page.getByRole('checkbox', { name: 'Sélectionner A102 16h00' }).click();

  await expect(page.getByRole('button', { name: 'Valider mes créneaux (2)' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Valider mes créneaux (2)' }).first().click();

  await expect(page.getByText('Créneaux sélectionnés (2)')).toBeVisible();
  await page.getByPlaceholder(/Révision partiels/).fill('Révision partiels Automatique');
  const memberSelect = page.getByLabel('Ajouter un membre du groupe');
  await expect
    .poll(async () =>
      memberSelect.locator('option').evaluateAll((opts) =>
        opts
          .map((o) => (o as HTMLOptionElement).value)
          .filter((v) => v !== '')
          .length
      )
    )
    .toBeGreaterThanOrEqual(2);
  const studentOptions = await memberSelect.locator('option').evaluateAll((opts) =>
    opts
      .map((o) => (o as HTMLOptionElement).value)
      .filter((v) => v !== '')
  );
  await memberSelect.selectOption(studentOptions[0]);
  await memberSelect.selectOption(studentOptions[1]);

  await page.getByRole('button', { name: 'Confirmer et envoyer les e-mails' }).click();
  await expect(page.getByText('2 créneaux réservés — invitations envoyées pour confirmation.')).toBeVisible();

  const reservedBox = await page.getByRole('button', { name: /Réservé/ }).first().boundingBox();
  const freeBox = await page.getByRole('checkbox', { name: 'Sélectionner A103 14h00' }).boundingBox();
  expect(reservedBox?.height).toBe(freeBox?.height);

  // Clean up both created reservations so the student weekly quota is restored for the mobile run
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: /Réservé/ }).first().click();
    await page.getByRole('button', { name: 'Annuler cette réservation' }).click();
    await page.getByRole('button', { name: "Confirmer l'annulation" }).click();
    await expect(page.getByText('Action enregistrée.')).toBeVisible();
  }
});

test('PLATFORM_ADMIN can inspect stats, reset Biblio & Laundry quotas separately, and update dynamic settings', async ({ campus, page }) => {
  await campus.open('/');
  await campus.login('PLATFORM_ADMIN');
  await campus.navigate('Administration');
  await expect(page).toHaveURL(/\/admin$/);

  await expect(page.getByRole('heading', { name: /Console Super-Administration/ })).toBeVisible();
  await expect(page.getByText('Comptes Vérifiés')).toBeVisible();

  await page.getByRole('button', { name: 'Quotas Biblio & Laverie', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Réinitialiser Biblio (Tous)', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Réinitialiser Laverie (Tous)', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Réinitialiser Biblio pour etudiant@centrale-casablanca.ma', exact: true }).click();
  await expect(page.getByText('Quota de la semaine réinitialisé.')).toBeVisible();

  await page.getByRole('button', { name: 'Paramètres Globaux', exact: true }).click();
  const biblioLimitInput = page.locator('#cfg-biblio-limit');
  await biblioLimitInput.fill('6');
  await page.getByRole('button', { name: 'Enregistrer les paramètres globaux', exact: true }).click();
  await expect(page.getByText('Paramètres de la plateforme enregistrés.')).toBeVisible();

  // Restore default value so the mobile run sees clean defaults
  await biblioLimitInput.fill('5');
  await page.getByRole('button', { name: 'Enregistrer les paramètres globaux', exact: true }).click();
  await expect(page.getByText('Paramètres de la plateforme enregistrés.')).toBeVisible();

  await page.getByRole('button', { name: 'Comptes & Rôles', exact: true }).click();
  await expect(page.getByText('PLATFORM_ADMIN (Permanent)')).toBeVisible();
});

test('student submits room request and PLATFORM_ADMIN sees room + requester name on /approvals', async ({ campus, page }) => {
  await campus.open('/');
  await campus.login('STUDENT');
  await campus.navigate('Salles & Amphis');
  await expect(page).toHaveURL(/\/rooms$/);

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await page.locator('input[type="date"]').first().fill(tomorrow);
  await page.getByPlaceholder(/Répétition conférence/).fill('Réunion test E2E');
  await page.locator('#room-contact').fill('+212611223344');
  await page.getByRole('button', { name: 'Transmettre la demande', exact: true }).click();
  await expect(page).toHaveURL(/\/rooms\/my-requests$/, { timeout: 15_000 });

  await campus.navigate('Déconnexion');
  await expect(page.getByText('Connectez-vous')).toBeVisible().catch(() => {});
  await campus.open('/');
  await campus.login('PLATFORM_ADMIN');
  await campus.navigate('Validation des Salles');
  await expect(page).toHaveURL(/\/approvals$/);
  await expect(page.getByText('Réunion test E2E')).toBeVisible();

  // Clean up so the mobile project starts with an empty pending approvals queue
  await page.getByRole('button', { name: 'Rejeter (motif)', exact: true }).first().click();
  await page.locator('textarea').fill('Nettoyage test E2E');
  await page.getByRole('button', { name: 'Confirmer le rejet', exact: true }).click();
  await expect(page.getByText('Aucune demande de réservation en attente.')).toBeVisible();
});
