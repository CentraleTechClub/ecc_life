import { test as base, expect, type Page } from '@playwright/test';

export type Role =
  | 'STUDENT'
  | 'CLUB_LEAD'
  | 'SCOLARITE_STAFF'
  | 'CAMPUS_STAFF'
  | 'BIBLIO_ADMIN'
  | 'LAUNDRY_ADMIN'
  | 'MUSIC_APPROVER'
  | 'SECURITY_GUARD'
  | 'PLATFORM_ADMIN';

export const ROLE_EMAILS: Record<Role, string> = {
  STUDENT: 'etudiant@centrale-casablanca.ma',
  CLUB_LEAD: 'bde.ecc@centrale-casablanca.ma',
  SCOLARITE_STAFF: 'scolarite@centrale-casablanca.ma',
  CAMPUS_STAFF: 'campus@centrale-casablanca.ma',
  BIBLIO_ADMIN: 'bibliobox@centrale-casablanca.ma',
  LAUNDRY_ADMIN: 'laundry@centrale-casablanca.ma',
  MUSIC_APPROVER: 'jovitejeanpaul.gbatta@centrale-casablanca.ma',
  SECURITY_GUARD: 'securite@centrale-casablanca.ma',
  PLATFORM_ADMIN: 'centraletech@centrale-casablanca.ma',
};

export const DEMO_PASSWORD = 'Smoke-only-password-123';

export const test = base.extend<{ campus: CampusFixture }>({
  campus: async ({ context, page }, use) => {
    const campus = new CampusFixture(page);
    const failures: string[] = [];

    page.on('pageerror', (error) => failures.push(error.message));

    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === 'http://127.0.0.1:4173') {
        return route.continue();
      }
      failures.push(`Unexpected external request: ${url.origin}${url.pathname}`);
      return route.abort();
    });

    await use(campus);
    expect(failures, 'Uncaught JS errors and unexpected external requests').toEqual([]);
  },
});

export { expect };

class CampusFixture {
  constructor(readonly page: Page) {}

  async open(path = '/') {
    await this.page.goto(path);
  }

  async navigate(label: string) {
    const headerLink = this.page.locator('header').getByRole('link', { name: label, exact: true }).locator('visible=true').first();
    if (await headerLink.isVisible()) {
      await headerLink.click();
      return;
    }

    const headerBtn = this.page.locator('header').getByRole('button', { name: label, exact: true }).locator('visible=true').first();
    if (await headerBtn.isVisible()) {
      await headerBtn.click();
      return;
    }

    const pageLink = this.page.getByRole('link', { name: label, exact: true }).locator('visible=true').first();
    if (await pageLink.isVisible()) {
      await pageLink.click();
      return;
    }

    const pageBtn = this.page.getByRole('button', { name: label, exact: true }).locator('visible=true').first();
    if (await pageBtn.isVisible()) {
      await pageBtn.click();
      return;
    }

    await this.page.getByRole('button', { name: 'Menu de navigation' }).click();

    const mobileLink = this.page.locator('header').getByRole('link', { name: label, exact: true }).locator('visible=true').first();
    if (await mobileLink.isVisible()) {
      await mobileLink.click();
      return;
    }

    await this.page.locator('header').getByRole('button', { name: label, exact: true }).locator('visible=true').first().click();
  }

  async login(role: Role = 'STUDENT', password = DEMO_PASSWORD, emailOverride?: string) {
    await this.navigate('Connexion');
    await this.page.getByLabel(/Adresse e-mail institutionnelle/).fill(emailOverride ?? ROLE_EMAILS[role]);
    await this.page.getByLabel('Mot de passe *', { exact: true }).fill(password);
    await this.page.getByRole('button', { name: 'Se connecter', exact: true }).click();
    await expect(this.page.getByRole('heading', { name: 'Connexion ECC Campus' })).toBeHidden();
  }
}
