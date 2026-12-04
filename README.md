# Free Smart Tools

**Simple. Fast. Free. No Sign Up Required.**

Free Smart Tools is a privacy-first, browser-local collection of 23 free online image, PDF, text, calculator, and converter utilities built with React, TypeScript, Vite, and Tailwind CSS.

## Local Development

```bash
npm install
npm run dev
```

Build the production static site into `dist/`:

```bash
npm run build
```

## Deploying to GitHub Pages

### Option 1: Automatic Deployment with GitHub Actions (Recommended)

Works for user/organization sites (`https://<username>.github.io/`), project repositories (`https://<username>.github.io/<repo-name>/`), and custom domains.

1. Create a GitHub repository and upload all files from `free-smart-tools-source.zip` to the `main` branch.
2. In your GitHub repository, open **Settings -> Pages**.
3. Under **Build and deployment -> Source**, select **GitHub Actions**.
4. Every push to `main` automatically runs `.github/workflows/deploy.yml` and publishes `dist/`.

### Option 2: Direct Static HTML/CSS/JS Upload

If you downloaded `free-smart-tools-github-pages.zip`:

1. Extract the ZIP archive and upload its contents (the files inside, including `index.html`, `404.html`, `.nojekyll`, `assets/`, and tool folders) to a root repository (`<username>.github.io` or a custom-domain GitHub Pages repository).
2. In **Settings -> Pages**, choose **Deploy from a branch** (`main` / `/(root)`).

> Note: If hosting compiled static files in a repository subpath (`https://<username>.github.io/<repo-name>/`) without GitHub Actions, rebuild with `npx vite build --base=/<repo-name>/` so all scripts, CSS, and tool links resolve under the subpath.

## Optional Environment Variables

Copy `.env.example` to set optional build-time metadata:

- `VITE_GA_MEASUREMENT_ID`: Google Analytics 4 Measurement ID (`G-XXXXXXXXXX`)
- `VITE_GSC_VERIFICATION`: Google Search Console meta verification token
- `APP_URL`: Canonical origin URL (e.g. `https://example.com`)
