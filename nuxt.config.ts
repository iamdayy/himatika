import tailwindcss from "@tailwindcss/vite";

// Auth cookie attributes must match the SERVED context, and they are baked
// at build time (auth module options, not runtimeConfig):
// - Production HTTPS (Vercel): Secure + SameSite=None + explicit domain.
// - Local dev / plain-HTTP e2e: host-only Lax cookies — browsers silently
//   drop Secure/cross-domain cookies on HTTP, so every full page load
//   would look "logged out".
// COOKIE_SECURE=true|false overrides the NODE_ENV default; an empty
// COOKIE_DOMAIN means a host-only cookie (any host, incl. 127.0.0.1).
const cookieSecure =
  process.env.COOKIE_SECURE === "true"
    ? true
    : process.env.COOKIE_SECURE === "false"
      ? false
      : process.env.NODE_ENV === "production";
const cookieSameSite = cookieSecure ? "none" : "lax";
const cookieDomain = process.env.COOKIE_DOMAIN || undefined;

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  hooks: {
    close: (nuxt) => {
      // Never force-exit inside vitest: @nuxt/test-utils closes its own Nuxt
      // instance while loading the config, and process.exit() here killed the
      // whole test run silently with code 0 (false-green suites).
      if (!nuxt.options._prepare && !process.env.VITEST) process.exit();
    },
  },
  routeRules: {
    // 1. Dashboard & Profile: Render di browser saja (SPA)
    "/dashboard/**": { ssr: false },
    "/profile/**": { ssr: false },
    "/administrator/**": { ssr: false },
    "/api/news": {
      security: {
        xssValidator: false,
        csrf: false,
      },
    },
    "/api/news/**": {
      security: {
        xssValidator: false,
        csrf: false,
      },
    },
    "/api/agenda": {
      security: {
        xssValidator: false,
        csrf: false,
      },
    },
    "/api/agenda/**": {
      security: {
        xssValidator: false,
        csrf: false,
      },
    },
    "/api/storage/**": {
      security: {
        xssValidator: false,
        csrf: false,
      },
    },
    "/api/admin/achievement": {
      security: {
        xssValidator: false,
        csrf: false,
      },
    },
    "/api/admin/achievement/**": {
      security: {
        xssValidator: false,
        csrf: false,
      },
    },
    "/api/project": {
      security: {
        xssValidator: false,
        csrf: false,
      },
    },
    "/api/project/**": {
      security: {
        xssValidator: false,
        csrf: false,
      },
    },
    "/api/config": {
      security: {
        xssValidator: false,
        csrf: false,
      },
    },
    "/api/stats": {
      swr: 60 * 15, // Cache selama 15 menit
    },

    // 2.2 Security Rate Limiting (Nuxt Security)
    "/api/signin": {
      security: {
        rateLimiter: {
          tokensPerInterval: 10,
          interval: 60000,
          headers: false,
        },
      },
    },
    "/api/signup": {
      security: {
        rateLimiter: {
          tokensPerInterval: 10,
          interval: 60000,
          headers: false,
        },
      },
    },
    "/api/reset-password": {
      security: {
        rateLimiter: {
          tokensPerInterval: 10,
          interval: 60000,
          headers: false,
        },
      },
    },
    "/api/otp/generate": {
      security: {
        rateLimiter: {
          tokensPerInterval: 5,
          interval: 60000,
          headers: false,
        },
      },
    },
    "/api/otp/verify": {
      security: {
        rateLimiter: {
          tokensPerInterval: 10,
          interval: 60000,
          headers: false,
        },
      },
    },
    "/api/agenda/**/participant/register": {
      security: {
        rateLimiter: {
          tokensPerInterval: 5,
          interval: 60000,
          headers: false,
        },
      },
    },

    // 3. Halaman yang tidak pernah berubah (Static)
    "/login": { ssr: false },
    "/register": { ssr: false },
    "/forgot-password": { ssr: false },
    "/change-password": { ssr: false },
    "/change-email": { ssr: false },
    "/api/*": {
      cors: true,
      headers: {
        "Access-Control-Allow-Origin": process.env.PUBLIC_URI,
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers":
          "Content-Type, Authorization, content-length",
      },
    },
  },
  sourcemap: {
    server: false,
    client: false,
  },
  ssr: true,
  devtools: { enabled: process.env.NODE_ENV !== "production" },
  runtimeConfig: {
    encryptionKey: process.env.ENCRYPTION_KEY,
    jwtSecret: process.env.JWT_SECRET,
    upstashRedisRestUrl: process.env.UPSTASH_REDIS_REST_URL,
    upstashRedisRestToken: process.env.UPSTASH_REDIS_REST_TOKEN,
    mongodb_uri: process.env.HIMATIKA_MONGODB_URI,
    dbName: process.env.DBNAME,
    vercelBlobToken: process.env.BLOB_READ_WRITE_TOKEN,
    storageDir: process.env.BLOB_URI,
    resend_api_key: process.env.RESEND_API_KEY,
    resend_from: process.env.RESEND_FROM,
    recaptcha_site_key: process.env.RECAPTCHA_SITE_KEY,
    recaptcha_secret_key: process.env.RECAPTCHA_SECRET_KEY,
    midtrans_url: process.env.MIDTRANS_URL,
    midtrans_client_key: process.env.MIDTRANS_CLIENT_KEY,
    midtrans_server_key: process.env.MIDTRANS_SERVER_KEY,
    r2_account_id: process.env.R2_ACCOUNT_ID,
    r2_access_key_id: process.env.R2_ACCESS_KEY_ID,
    r2_secret_access_key: process.env.R2_SECRET_ACCESS_KEY,
    r2_bucket_name: process.env.R2_BUCKET_NAME,
    r2_public_domain: process.env.R2_PUBLIC_DOMAIN,
    pdf_worker_api_url: process.env.PDF_WORKER_API_URL,
    public: {
      appname: process.env.APPNAME,
      api_uri: process.env.PUBLIC_URI_API,
      public_uri: process.env.PUBLIC_URI,
      version: process.env.VERSION,
    },
    googleClientId: process.env.GOOGLE_CLIENT_ID,
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET,
    wahaUrl: process.env.WAHA_URL,
    wahaSession: process.env.WAHA_SESSION || "default",
    wahaApiKey: process.env.WAHA_API_KEY,
    himatikaJWTSecret: process.env.HIMATIKA_JWT_SECRET,
  },
  app: {
    pageTransition: { name: "page", mode: "out-in" },
    layoutTransition: { name: "layout", mode: "out-in" },
  },
  modules: [
    "@nuxt/image",
    "@nuxt/ui",
    "@sidebase/nuxt-auth",
    "nuxt-i18n-micro",
    "nuxt-qrcode",
    "@vueuse/nuxt",
    "@pinia/nuxt",
    "nuxt-security",
    "@vite-pwa/nuxt",
    "@nuxt/test-utils/module",
    // "@vercel/speed-insights",
  ],
  pwa: {
    manifest: {
      name: "Himatika App",
      short_name: "Himatika",
      description:
        "Aplikasi Sistem Informasi Himpunan Mahasiswa Informatika ITSNU Pekalongan",
      theme_color: "#ffffff",
      icons: [
        {
          src: "android-chrome-192x192.png",
          sizes: "192x192",
          type: "image/png",
        },
        {
          src: "android-chrome-512x512.png",
          sizes: "512x512",
          type: "image/png",
        },
      ],
    },
    workbox: {
      navigateFallback: "/",
      globPatterns: ["**/*.{js,css,html,png,svg,ico,woff2}"],
      runtimeCaching: [
        {
          urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
          handler: "CacheFirst",
          options: {
            cacheName: "google-fonts-cache",
            expiration: {
              maxEntries: 10,
              maxAgeSeconds: 60 * 60 * 24 * 365, // <== 365 days
            },
            cacheableResponse: {
              statuses: [0, 200],
            },
          },
        },
        {
          urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
          handler: "CacheFirst",
          options: {
            cacheName: "gstatic-fonts-cache",
            expiration: {
              maxEntries: 10,
              maxAgeSeconds: 60 * 60 * 24 * 365, // <== 365 days
            },
            cacheableResponse: {
              statuses: [0, 200],
            },
          },
        },
      ],
    },
    client: {
      installPrompt: true,
      periodicSyncForUpdates: 3600,
    },
    devOptions: {
      enabled: true,
      suppressWarnings: true,
      navigateFallbackAllowlist: [/^\/$/],
      type: "module",
    },
  },
  security: {
    headers: {
      crossOriginEmbedderPolicy: "unsafe-none",
      contentSecurityPolicy: {
        "img-src": [
          "self",
          "data:",
          "blob:",
          "https:",
          "http:",
          process.env.PUBLIC_URI || "http://localhost:3000",
        ],
      },
      permissionsPolicy: {
        camera: ["self"],
      },
    },
    requestSizeLimiter: {
      maxRequestSizeInBytes: 10 * 1024 * 1024, // 10MB
    },
    rateLimiter: {
      tokensPerInterval: 1500,
      interval: 60000,
      driver: {
        name: "lruCache",
      },
    },
  },

  css: ["./app/assets/css/main.css"],
  colorMode: {
    preference: "system",
    fallback: "light",
  },
  i18n: {
    strategy: "no_prefix",
    locales: [
      { code: "en", iso: "en-US", dir: "ltr" },
      { code: "id", iso: "id-ID", dir: "ltr" },
    ],
    defaultLocale: "id",
    translationDir: "locales",
    meta: true,
    autoDetectPath: "*",
  },
  qrcode: {
    options: {
      variant: {
        inner: "circle",
        marker: "rounded",
        pixel: "rounded",
      },
      radius: 1,
      blackColor: "currentColor",
      whiteColor: "transparent",
    },
  },
  image: {
    providers: {
      imagekit: {
        name: "localProvider",
        provider: "~/providers/localProvider.ts",
        options: {
          // ... provider options
          baseURL: process.env.PUBLIC_URI,
        },
      },
    },
    dir: "public",
    format: ["webp"],
    screens: {
      xs: 320,
      sm: 640,
      md: 768,
      lg: 1024,
      xl: 1280,
      xxl: 1536,
      "2xl": 1536,
    },
  },
  fonts: {
    provider: "google",
  },
  icon: {
    collections: ["heroicons", "uil", "ion", "ph"],
  },
  ui: {},
  auth: {
    baseURL: "/api",
    globalAppMiddleware: true,
    provider: {
      type: "local",
      endpoints: {
        signIn: { path: "/signin", method: "post" },
        signOut: { path: "/signout", method: "get" },
        getSession: { path: "/session", method: "get" },
      },
      token: {
        type: "Bearer",
        cookieName: "auth.token",
        headerName: "Authorization",
        maxAgeInSeconds: 604800,
        sameSiteAttribute: cookieSameSite,
        secureCookieAttribute: cookieSecure,
        cookieDomain: cookieDomain,
      },
      refresh: {
        isEnabled: true,
        endpoint: { path: "/refresh", method: "post" },
        token: {
          cookieName: "auth.refresh-token",
          signInResponseRefreshTokenPointer: "/refreshToken",
          refreshResponseTokenPointer: "/token",
          refreshRequestTokenPointer: "/refreshToken",
          maxAgeInSeconds: 7776000,
          sameSiteAttribute: cookieSameSite,
          secureCookieAttribute: cookieSecure,
          cookieDomain: cookieDomain,
        },
      },
      session: {
        dataType: {
          username: "string",
          key: "string",
          token: "string",
          member: {
            NIM: "number",
            fullName: "string",
            avatar: "string",
            email: "string",
            phone: "string",
            organizer: "{role: string; period: {start: Date; end: Date}}",
            status: "'active' | 'inactive' | 'free' | 'deleted'",
            semester: "number",
            class: "string",
            sex: "'female' | 'male'",
          },
          guest: {
            fullName: "string",
            email: "string",
            phone: "string",
            instance: "string",
            avatar: "string",
            NIM: "number",
            class: "string",
            semester: "number",
            prodi: "string",
          },
        },
      },
    },
    sessionRefresh: {
      enablePeriodically: 1000 * 60 * 15,
      // Disabled: every window focus triggered a full token rotation plus
      // a session fetch. On serverless (Vercel) a focus during a cold start
      // turns a slow response into a client-side logout, and N tabs focusing
      // at once stampede the rotation endpoint. The 15-minute periodic
      // refresh plus on-401 refresh already keep the 60-minute token fresh.
      enableOnWindowFocus: false,
    },
  },
  telemetry: false,
  vite: {
    plugins: [tailwindcss() as any],
    build: {
      sourcemap: false,
    },
    css: {
      devSourcemap: false,
    },
  },
});
