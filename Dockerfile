# The client app (app.feasibility.earth): a Next.js standalone server, run as an unprivileged user.
#
#   docker build -t feasibility-earth-web .
#   docker run -p 3000:3000 feasibility-earth-web
#
# BACKEND_URL and the NEXT_PUBLIC_* values are read when the app is BUILT: next.config.ts turns BACKEND_URL into the
# proxy rules (/api, /version and the fallback for pages not ported yet), and Next.js inlines NEXT_PUBLIC_* into the
# browser code. BACKEND_URL is also read at run time by the server side (the session check), so the compose file
# sets it again. The default is the backend's service name on the production Docker network (app-network): `web`.
# Nothing secret is built in: this app holds no keys, and the session lives in the backend's cookie.
#
# Base image pinned by digest, like the backend's (FET-65): an update is a reviewed change.
ARG NODE_IMAGE=node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Exactly the lockfile's versions; no install scripts run.
RUN npm ci --ignore-scripts --no-audit --no-fund

FROM ${NODE_IMAGE} AS build
WORKDIR /app
ARG BACKEND_URL=http://web:8000
ARG NEXT_PUBLIC_SIGNIN_LINKS=0
ARG NEXT_PUBLIC_SUPPORT_EMAIL=info@feasibility.earth
ARG NEXT_PUBLIC_PRIVACY_URL=https://www.feasibility.earth/privacy
ENV NEXT_TELEMETRY_DISABLED=1 \
    BACKEND_URL=$BACKEND_URL \
    NEXT_PUBLIC_SIGNIN_LINKS=$NEXT_PUBLIC_SIGNIN_LINKS \
    NEXT_PUBLIC_SUPPORT_EMAIL=$NEXT_PUBLIC_SUPPORT_EMAIL \
    NEXT_PUBLIC_PRIVACY_URL=$NEXT_PUBLIC_PRIVACY_URL
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM ${NODE_IMAGE} AS run
WORKDIR /app
ARG BACKEND_URL=http://web:8000
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    BACKEND_URL=$BACKEND_URL \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# Not root (ISO/IEC 27001:2022 A.8.2): uid 10001, as the backend's containers (FET-41). The files belong to root and
# are read-only for the app, so a flaw in it cannot rewrite its own code.
RUN addgroup -S -g 10001 app && adduser -S -D -H -u 10001 -G app app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER 10001
EXPOSE 3000
# Up when the server answers: any status below 500 (the sign-in page is a 200; a redirect is fine too).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/login',{redirect:'manual'}).then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
