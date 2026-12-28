import { o as __toESM } from "../_runtime.mjs";
import { Wt as require_react, _ as createRootRoute, d as HeadContent, g as createFileRoute, h as lazyRouteComponent, m as Outlet, p as createRouter, u as Scripts, v as useRouter, y as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { a as TriangleAlert } from "../_libs/lucide-react.mjs";
import { a as number, c as union, i as literal, l as unknown, n as _enum, o as object, r as discriminatedUnion, s as string, t as number$1 } from "../_libs/zod.mjs";
// node_modules/.nitro/vite/services/ssr/assets/router-BPjLWAaQ.js
var import_jsx_runtime = require_jsx_runtime();
var import_react = /* @__PURE__ */ __toESM(require_react());
var __defProp = Object.defineProperty;
var __exportAll = (all, flags) => {
	let target = Object.setPrototypeOf({}, null);
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!(flags & 1)) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return flags & 2 ? target : Object.preventExtensions(target);
};
var _0001_ski_sessions_default = "-- Isola Piste V1: server-backed friend sessions, quick pings, and group chat\nCREATE TABLE IF NOT EXISTS ski_sessions (\n  code TEXT PRIMARY KEY,\n  admin_member_id TEXT NOT NULL,\n  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),\n  expires_at TIMESTAMPTZ NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS ski_members (\n  id TEXT PRIMARY KEY,\n  session_code TEXT NOT NULL REFERENCES ski_sessions(code) ON DELETE CASCADE,\n  token TEXT NOT NULL,\n  name TEXT NOT NULL,\n  color_index INTEGER NOT NULL DEFAULT 0,\n  role TEXT NOT NULL DEFAULT 'member',\n  lon DOUBLE PRECISION,\n  lat DOUBLE PRECISION,\n  speed DOUBLE PRECISION,\n  heading DOUBLE PRECISION,\n  accuracy DOUBLE PRECISION,\n  seg_name TEXT,\n  seg_kind TEXT,\n  gps_active BOOLEAN NOT NULL DEFAULT FALSE,\n  last_fix_at TIMESTAMPTZ,\n  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),\n  kicked BOOLEAN NOT NULL DEFAULT FALSE\n);\n\nCREATE INDEX IF NOT EXISTS idx_ski_members_session ON ski_members(session_code);\n\nCREATE TABLE IF NOT EXISTS ski_pings (\n  id TEXT PRIMARY KEY,\n  session_code TEXT NOT NULL REFERENCES ski_sessions(code) ON DELETE CASCADE,\n  member_id TEXT NOT NULL,\n  member_name TEXT NOT NULL,\n  color_index INTEGER NOT NULL DEFAULT 0,\n  kind TEXT NOT NULL,\n  label TEXT NOT NULL,\n  lon DOUBLE PRECISION,\n  lat DOUBLE PRECISION,\n  seg_name TEXT,\n  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()\n);\n\nCREATE INDEX IF NOT EXISTS idx_ski_pings_session_time ON ski_pings(session_code, created_at DESC);\n\nCREATE TABLE IF NOT EXISTS ski_messages (\n  id TEXT PRIMARY KEY,\n  session_code TEXT NOT NULL REFERENCES ski_sessions(code) ON DELETE CASCADE,\n  member_id TEXT NOT NULL,\n  member_name TEXT NOT NULL,\n  color_index INTEGER NOT NULL DEFAULT 0,\n  body TEXT NOT NULL,\n  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()\n);\n\nCREATE INDEX IF NOT EXISTS idx_ski_messages_session_time ON ski_messages(session_code, created_at DESC);\n";
/**
* Migration bookkeeping shared by the two appliers — `scripts/migrate.mjs`
* (deploy, `readdir`) and `src/lib/db.ts` (PGLite preview, `import.meta.glob`).
*
* Applied files are keyed by BASENAME, so the same file applies once no matter
* which directory it is globbed from. That is what makes the auth schema safe to
* copy from `migrations/auth/` into `migrations/` when an app turns sign-in on:
* a database that already has `0001_auth.sql` will not re-run it.
*
* Neither applier descends into subdirectories, so `migrations/auth/*.sql` is
* out of scope for both until it is copied up.
*/
/**
* The `_migrations` key for a migration path (or bare filename).
* @param {string} path
* @returns {string}
*/
function migrationName(path) {
	return path.split("/").pop() ?? path;
}
/**
* @param {string} path
* @returns {boolean}
*/
function isMigrationFile(path) {
	return path.endsWith(".sql");
}
/**
* Migrations in `paths` that are not yet in `applied`, in apply order.
* Non-`.sql` entries (a `readdir` also yields `migrations/auth/`) are dropped.
* @param {Iterable<string>} paths
* @param {Iterable<string>} applied
* @returns {Array<{ name: string, path: string }>}
*/
function pendingMigrations(paths, applied) {
	const done = new Set(applied);
	return [...paths].filter(isMigrationFile).map((path) => ({
		name: migrationName(path),
		path
	})).sort((a, b) => a.name.localeCompare(b.name)).filter(({ name }) => !done.has(name));
}
var rawDatabaseUrl = typeof process !== "undefined" ? process.env.DATABASE_URL : void 0;
var databaseUrl = rawDatabaseUrl && rawDatabaseUrl.trim() ? rawDatabaseUrl : void 0;
/**
* Active backend: real **Neon** when `DATABASE_URL` is set (deployed / configured
* sandbox), otherwise a local embedded **PGLite** (Postgres compiled to WASM) so
* the app has a working database even with nothing configured — the live preview
* included. Swap in Neon later by just setting `DATABASE_URL`; no code changes.
*/
var dbSource = databaseUrl ? "neon" : "pglite";
/**
* Init state lives on globalThis as promises: dev HMR creates new instances of
* this module, and two instances racing module-level state would open a second
* pool or run two concurrent PGLite migration passes (whose duplicate
* `_migrations` insert rejects — and would get memoized, poisoning every later
* `getSql()`). A failed init clears its slot so the next call retries.
*/
var globalRef$1 = globalThis;
/**
* Result-type parity: Postgres sends every value as text plus a type OID — the
* JS value is the DRIVER's parsing choice, and pg and PGLite disagree (pg:
* int8 -> string, date -> local-midnight Date; PGLite: int8 -> BigInt, which
* JSON.stringify rejects, date -> UTC Date). Normalize both so preview and
* production return identical, JSON-safe shapes:
*   int8/bigint (incl. count(*)) -> number (past 2^53 loses precision — cast
*                                   `::text` if you ever need huge integers)
*   date                         -> 'YYYY-MM-DD' string
*   interval                     -> Postgres interval text
* numeric already comes back as a string on both (arbitrary precision).
*/
var OID_INT8 = 20;
var OID_DATE = 1082;
var OID_INTERVAL = 1186;
var identity = (v) => v;
/** Wrap a query runner in the tagged-template + `.query()` `Sql` surface. */
function toSql(run) {
	const sql = (async (strings, ...values) => {
		let text = strings[0];
		for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1]}`;
		return run(text, values);
	});
	sql.query = (text, params = []) => run(text, params);
	return sql;
}
function createNeonSql() {
	globalRef$1.__pgSqlPromise__ ??= (async () => {
		const { Pool, types } = await import("../_libs/pg.mjs");
		types.setTypeParser(OID_INT8, Number);
		types.setTypeParser(OID_DATE, identity);
		types.setTypeParser(OID_INTERVAL, identity);
		const pool = new Pool({ connectionString: databaseUrl });
		return toSql(async (text, params) => {
			return (await pool.query(text, params)).rows;
		});
	})().catch((err) => {
		globalRef$1.__pgSqlPromise__ = void 0;
		throw err;
	});
	return globalRef$1.__pgSqlPromise__;
}
async function createPgliteSql() {
	globalRef$1.__pgliteInstance__ ??= (async () => {
		const { PGlite } = await import("../_libs/electric-sql__pglite.mjs").then((n) => n.t);
		const pg = new PGlite({ parsers: {
			[OID_INT8]: Number,
			[OID_DATE]: identity,
			[OID_INTERVAL]: identity
		} });
		await pg.waitReady;
		await pg.exec("create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())");
		return pg;
	})().catch((err) => {
		globalRef$1.__pgliteInstance__ = void 0;
		throw err;
	});
	const pg = await globalRef$1.__pgliteInstance__;
	const migrate = async () => {
		const migrations = /* #__PURE__ */ Object.assign({ "/migrations/0001_ski_sessions.sql": _0001_ski_sessions_default });
		const done = (await pg.query("select name from _migrations")).rows.map((r) => r.name);
		for (const { name, path } of pendingMigrations(Object.keys(migrations), done)) await pg.transaction(async (tx) => {
			await tx.exec(migrations[path]);
			await tx.query("insert into _migrations (name) values ($1)", [name]);
		});
	};
	const pass = (globalRef$1.__pgliteMigrateChain__ ?? Promise.resolve()).catch(() => void 0).then(migrate);
	globalRef$1.__pgliteMigrateChain__ = pass;
	await pass;
	return toSql(async (text, params) => {
		return (await pg.query(text, params)).rows;
	});
}
var sqlPromise = null;
async function createSql() {
	if (typeof window !== "undefined") throw new Error("@/lib/db is server-only — call getSql() from a createServerFn handler or a server route loader, never from client code.");
	return dbSource === "neon" ? createNeonSql() : createPgliteSql();
}
/**
* Get the shared, **server-only** SQL client. Neon when `DATABASE_URL` is set,
* otherwise the local PGLite fallback. Memoized — safe to call per request.
*
* Schema comes from `migrations/*.sql`, auto-applied before the first query on
* both backends — define tables there, never inline in server functions.
*/
function getSql() {
	sqlPromise ??= createSql().catch((err) => {
		sqlPromise = null;
		throw err;
	});
	return sqlPromise;
}
/**
* Finish DB bootstrap before the server handles traffic.
*
* - **PGLite** (preview / no `DATABASE_URL`): open the in-memory DB and apply
*   `migrations/*.sql`. Idempotent — concurrent callers share one promise.
* - **Neon**: no-op (pool is created lazily on first query).
*
* Vite `configureServer` awaits this at dev startup; production imports of this
* module kick it off immediately (see bottom of file).
*/
function ensureDbReady() {
	if (dbSource !== "pglite") return Promise.resolve();
	return getSql().then(() => void 0);
}
var globalBoot = globalThis;
if (typeof window === "undefined" && dbSource === "pglite") globalBoot.__pgBootstrapPromise__ ??= ensureDbReady().catch((err) => {
	globalBoot.__pgBootstrapPromise__ = void 0;
	console.error("[db] PGLite bootstrap failed:", err);
	throw err;
});
var FALLBACK_MESSAGE = "An unexpected error occurred. Try reloading the page.";
function errorMessage(error) {
	if (error instanceof Error && error.message) return error.message;
	if (typeof error === "string" && error) return error;
	return FALLBACK_MESSAGE;
}
function AppErrorComponent({ error }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "text-red-500",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, {
					className: "size-10",
					strokeWidth: 2
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "text-lg font-semibold",
				children: "Something went wrong"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "max-w-md text-sm break-words text-zinc-500 dark:text-zinc-400",
				children: errorMessage(error)
			})
		]
	});
}
/**
* Path-based preview hosts serve the dev server under `/{port_id}/` and strip
* that prefix before forwarding, so SSR sees `/` while the browser URL keeps the
* prefix. TanStack Start resets `basepath` on hydration, so a `rewrite` keeps
* client routing and generated links aligned with the public URL.
*/
var PATH_BASED_PREVIEW_HOSTS = /* @__PURE__ */ new Set([
	"preview.grok.genai.mil",
	"preview.grok.mil",
	"preview.grokgsac.com"
]);
var PORT_ID_PREFIX = /^\/hds-[a-z0-9]+-\d+-[a-z0-9]+(?=\/|$)/i;
function previewPathPrefix(hostname, pathname) {
	if (!PATH_BASED_PREVIEW_HOSTS.has(hostname.toLowerCase())) return void 0;
	return PORT_ID_PREFIX.exec(pathname)?.[0];
}
function prefixRewrite(prefix) {
	return {
		input: ({ url }) => {
			if (url.pathname === prefix) url.pathname = "/";
			else if (url.pathname.startsWith(`${prefix}/`)) url.pathname = url.pathname.slice(prefix.length);
			return url;
		},
		output: ({ url }) => {
			url.pathname = `${prefix}${url.pathname}`;
			return url;
		}
	};
}
function previewPathRewrite() {
	if (typeof window === "undefined") return void 0;
	const prefix = previewPathPrefix(window.location.hostname, window.location.pathname);
	return prefix ? prefixRewrite(prefix) : void 0;
}
/**
* App-wide client provider mounted once near the root (in `src/routes/__root.tsx`):
*
*   <AuthProvider><Outlet /></AuthProvider>
*
* Better Auth's React client (`@/lib/auth/client`) needs NO context provider —
* its `useSession()` works standalone — so this is a passthrough today. It's
* kept as the single, stable mount point for any future client-side providers
* (e.g. a toast or theme provider) without churning the root shell.
*/
function AuthProvider({ children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children });
}
var CONNECTOR_TOKEN_READY_EVENT = "grok:connector-token-ready";
function isGrokEmbedderOrigin(origin) {
	try {
		const url = new URL(origin);
		if (url.protocol !== "https:" && url.protocol !== "http:") return false;
		const host = url.hostname.toLowerCase();
		if (host === "grok.com" || host.endsWith(".grok.com")) return true;
		if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return true;
		return false;
	} catch {
		return false;
	}
}
function isSandboxPreviewGuestHost(hostname) {
	const host = hostname.toLowerCase();
	return host === "grok-sandbox.com" || host.endsWith(".grok-sandbox.com");
}
function isRemintPreviewPair(guestHost, parentHost) {
	const guest = guestHost.toLowerCase();
	const parent = parentHost.toLowerCase();
	const i = guest.indexOf(".preview.");
	if (i <= 0) return false;
	const label = guest.slice(0, i);
	const rest = guest.slice(i + 9);
	if (label.includes(".") || !rest.includes(".")) return false;
	return parent === rest || parent === `grok.${rest}`;
}
function resolveParentEmbedderOrigin(parentIsSelf, referrer, ancestorOrigin, guestHostname = "") {
	if (parentIsSelf) return null;
	for (const candidate of [referrer, ancestorOrigin ?? ""].filter(Boolean)) try {
		const url = new URL(candidate.includes("://") ? candidate : `https://${candidate}`);
		if (url.protocol !== "https:" && url.protocol !== "http:") continue;
		if (isGrokEmbedderOrigin(url.origin)) return url.origin;
		if (isSandboxPreviewGuestHost(guestHostname) || isRemintPreviewPair(guestHostname, url.hostname)) return url.origin;
	} catch {}
	return null;
}
/**
* Guest side of the grok-web ↔ sandbox preview postMessage bridge.
*
* Activates only when this page is framed by an allowlisted Grok embedder.
* Top-level runs (download/export, local `npm run dev`, deployed sites) noop.
*/
var PREVIEW_BRIDGE_CHANNEL = "grok-preview-bridge";
var EnvelopeSchema = object({
	channel: literal(PREVIEW_BRIDGE_CHANNEL),
	version: number().int().positive(),
	type: string().min(1)
});
var HelloSchema = EnvelopeSchema.extend({ type: literal("hello") });
var NavigateSchema = EnvelopeSchema.extend({
	type: literal("navigate"),
	path: string().min(1)
});
var HistorySchema = EnvelopeSchema.extend({
	type: literal("history"),
	delta: union([literal(-1), literal(1)])
});
var ConnectorTokenReadySchema = EnvelopeSchema.extend({ type: literal("connector-token-ready") });
function isSafeBridgePath(path) {
	if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return false;
	try {
		return new URL(path, "https://preview.invalid").origin === "https://preview.invalid";
	} catch {
		return false;
	}
}
/**
* Origin of the Grok embedder framing this page, or null when the page runs
* top-level (download/export, local `npm run dev`, deployed sites) or under a
* non-Grok parent. Client-only; null during SSR.
*/
function resolveCurrentEmbedderOrigin() {
	if (typeof window === "undefined") return null;
	const ancestorOrigin = typeof location.ancestorOrigins !== "undefined" && location.ancestorOrigins.length > 0 ? location.ancestorOrigins[0] : null;
	return resolveParentEmbedderOrigin(window.parent === window, document.referrer, ancestorOrigin, window.location.hostname);
}
/**
* Install host↔guest messaging. Returns a dispose function.
* Noops (returns a no-op dispose) when not embedded under a Grok parent.
*/
function installPreviewHostBridge(options = {}) {
	const parentOrigin = resolveCurrentEmbedderOrigin();
	if (parentOrigin === null) return () => {};
	const ROOT_STATE_KEY = "__grokPreviewBridgeRoot";
	const originalPushState = window.history.pushState.bind(window.history);
	const originalReplaceState = window.history.replaceState.bind(window.history);
	const isAtHistoryRoot = () => {
		const state = window.history.state;
		return Boolean(state && typeof state === "object" && state[ROOT_STATE_KEY] === true);
	};
	try {
		const current = window.history.state;
		if (!(current !== null && typeof current === "object" && Object.prototype.hasOwnProperty.call(current, ROOT_STATE_KEY))) {
			const isRoot = window.history.length <= 1;
			originalReplaceState(current && typeof current === "object" ? {
				...current,
				[ROOT_STATE_KEY]: isRoot
			} : { [ROOT_STATE_KEY]: isRoot }, "", window.location.href);
		}
	} catch {}
	const post = (message) => {
		window.parent.postMessage(message, parentOrigin);
	};
	const reportLocation = () => {
		post({
			channel: PREVIEW_BRIDGE_CHANNEL,
			version: 1,
			type: "location",
			path: window.location.pathname || "/",
			search: window.location.search,
			hash: window.location.hash
		});
	};
	const reportRoutes = () => {
		const paths = options.getRoutePaths?.() ?? [];
		post({
			channel: PREVIEW_BRIDGE_CHANNEL,
			version: 1,
			type: "routes",
			paths
		});
	};
	const defaultNavigate = (path) => {
		if (!isSafeBridgePath(path)) return;
		try {
			const url = new URL(path, window.location.origin);
			if (url.origin !== window.location.origin) return;
			const next = `${url.pathname}${url.search}${url.hash}`;
			window.history.pushState(window.history.state, "", next);
			window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
		} catch {}
	};
	const navigate = (path) => {
		if (!isSafeBridgePath(path)) return;
		if (options.navigate) {
			options.navigate(path);
			return;
		}
		defaultNavigate(path);
	};
	const announce = () => {
		reportLocation();
		reportRoutes();
		post({
			channel: PREVIEW_BRIDGE_CHANNEL,
			version: 1,
			type: "ready"
		});
	};
	const onHello = (data) => {
		if (!HelloSchema.safeParse(data).success) return;
		announce();
	};
	const onNavigate = (data) => {
		const parsed = NavigateSchema.safeParse(data);
		if (!parsed.success) return;
		navigate(parsed.data.path);
		queueMicrotask(reportLocation);
	};
	const onHistory = (data) => {
		const parsed = HistorySchema.safeParse(data);
		if (!parsed.success) return;
		if (parsed.data.delta === -1 && isAtHistoryRoot()) return;
		window.history.go(parsed.data.delta);
	};
	const onConnectorTokenReady = (data) => {
		if (!ConnectorTokenReadySchema.safeParse(data).success) return;
		window.dispatchEvent(new Event(CONNECTOR_TOKEN_READY_EVENT));
	};
	const hostMessageHandlers = /* @__PURE__ */ new Map([
		["hello", onHello],
		["navigate", onNavigate],
		["history", onHistory],
		["connector-token-ready", onConnectorTokenReady]
	]);
	const onMessage = (event) => {
		if (event.source !== window.parent) return;
		if (event.origin !== parentOrigin) return;
		const envelope = EnvelopeSchema.safeParse(event.data);
		if (!envelope.success || envelope.data.version !== 1) return;
		hostMessageHandlers.get(envelope.data.type)?.(event.data);
	};
	const onPopState = () => {
		reportLocation();
	};
	const onHashChange = () => {
		reportLocation();
	};
	window.history.pushState = (data, unused, url) => {
		const next = data && typeof data === "object" ? {
			...data,
			[ROOT_STATE_KEY]: false
		} : data;
		originalPushState(next, unused, url);
		reportLocation();
	};
	window.history.replaceState = (data, unused, url) => {
		const next = isAtHistoryRoot() ? {
			...data && typeof data === "object" ? data : {},
			[ROOT_STATE_KEY]: true
		} : data;
		originalReplaceState(next, unused, url);
		reportLocation();
	};
	window.addEventListener("message", onMessage);
	window.addEventListener("popstate", onPopState);
	window.addEventListener("hashchange", onHashChange);
	announce();
	return () => {
		window.removeEventListener("message", onMessage);
		window.removeEventListener("popstate", onPopState);
		window.removeEventListener("hashchange", onHashChange);
		window.history.pushState = originalPushState;
		window.history.replaceState = originalReplaceState;
	};
}
/** Collect static path patterns from a TanStack route tree (best-effort). */
function collectRoutePathsFromTree(routeTree) {
	const paths = /* @__PURE__ */ new Set();
	const walk = (node) => {
		if (!node || typeof node !== "object") return;
		const record = node;
		const full = typeof record.fullPath === "string" ? record.fullPath : typeof record.path === "string" ? record.path : null;
		if (full !== null && full !== "") paths.add(full.startsWith("/") ? full : `/${full}`);
		else if (full === "") paths.add("/");
		const children = record.children;
		if (Array.isArray(children)) for (const child of children) walk(child);
		else if (children && typeof children === "object") for (const child of Object.values(children)) walk(child);
	};
	walk(routeTree);
	return [...paths];
}
/**
* Mount once in `__root.tsx` so the Grok preview chrome can drive navigation
* (and later receive registered routes). Noops when the app is not embedded.
*/
function PreviewHostBridge() {
	const router = useRouter();
	(0, import_react.useEffect)(() => {
		return installPreviewHostBridge({
			navigate: (path) => {
				router.history.push(path);
			},
			getRoutePaths: () => collectRoutePathsFromTree(router.routeTree)
		});
	}, [router]);
	return null;
}
var styles_default = "/assets/styles-DK91CqDj.css";
var APP_NAME = "Isola Piste";
var Route$3 = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1, viewport-fit=cover"
			},
			{ title: APP_NAME },
			{
				name: "description",
				content: "Plan d'Isola 2000 en temps réel : piste, remontée, vitesse et groupe."
			},
			{
				name: "theme-color",
				content: "#0b1520"
			}
		],
		links: [
			{
				rel: "icon",
				type: "image/svg+xml",
				href: "/favicon.svg"
			},
			{
				rel: "preconnect",
				href: "https://fonts.googleapis.com"
			},
			{
				rel: "preconnect",
				href: "https://fonts.gstatic.com",
				crossOrigin: "anonymous"
			},
			{
				rel: "stylesheet",
				href: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Outfit:wght@400;500;600;700&display=swap"
			},
			{
				rel: "stylesheet",
				href: styles_default
			},
			{
				rel: "manifest",
				href: "/__grok/manifest.webmanifest"
			},
			{
				rel: "apple-touch-icon",
				href: "/__grok/icon-180.png"
			}
		]
	}),
	component: () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("html", {
		lang: "fr",
		suppressHydrationWarning: true,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("head", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HeadContent, {}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("body", { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PreviewHostBridge, {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AuthProvider, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Outlet, {}) }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Scripts, {})
		] })]
	})
});
var $$splitComponentImporter = () => import("./routes-DxTwi6u_.mjs");
var Route$2 = createFileRoute("/")({ component: lazyRouteComponent($$splitComponentImporter, "component") });
/**
* WebRTC signaling over the app database (Neon deployed, PGLite in preview).
* Only rendezvous traffic passes through here — roster + SDP/ICE relay while a
* mesh forms; positions then flow peer-to-peer.
*/
var ID = string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
var signalSchema = object({
	op: literal("signal"),
	room: ID,
	from: ID,
	to: ID,
	kind: _enum([
		"offer",
		"answer",
		"ice"
	]),
	payload: unknown().refine((v) => v !== void 0 && JSON.stringify(v).length <= 32768, { message: "payload too large" })
});
var leaveSchema = object({
	op: literal("leave"),
	room: ID,
	peer: ID
});
var postSchema = discriminatedUnion("op", [signalSchema, leaveSchema]);
var PEER_TTL_SECONDS = 30;
var SIGNAL_TTL_SECONDS = 60;
var globalRef = globalThis;
function ensureSchema(sql) {
	globalRef.__rtcSchemaPromise__ ??= (async () => {
		await sql.query(`CREATE TABLE IF NOT EXISTS webrtc_peers (
         room TEXT NOT NULL,
         peer_id TEXT NOT NULL,
         name TEXT NOT NULL DEFAULT '',
         last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
         PRIMARY KEY (room, peer_id)
       )`);
		await sql.query(`CREATE TABLE IF NOT EXISTS webrtc_signals (
         id BIGSERIAL PRIMARY KEY,
         room TEXT NOT NULL,
         to_peer TEXT NOT NULL,
         from_peer TEXT NOT NULL,
         kind TEXT NOT NULL,
         payload JSONB NOT NULL,
         created_at TIMESTAMPTZ NOT NULL DEFAULT now()
       )`);
		await sql.query(`CREATE INDEX IF NOT EXISTS webrtc_signals_inbox
         ON webrtc_signals (room, to_peer, id)`);
	})().catch((err) => {
		globalRef.__rtcSchemaPromise__ = void 0;
		throw err;
	});
	return globalRef.__rtcSchemaPromise__;
}
async function roster(sql, room) {
	return (await sql.query(`SELECT peer_id, name FROM webrtc_peers
     WHERE room = $1 AND last_seen > now() - make_interval(secs => $2)
     ORDER BY peer_id LIMIT 32`, [room, PEER_TTL_SECONDS])).map((r) => ({
		id: r.peer_id,
		name: r.name
	}));
}
async function touchPeer(sql, room, peer, name) {
	await sql.query(`INSERT INTO webrtc_peers (room, peer_id, name, last_seen)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (room, peer_id)
     DO UPDATE SET last_seen = now(), name = EXCLUDED.name`, [
		room,
		peer,
		name
	]);
}
async function prune(sql) {
	await Promise.all([sql.query(`DELETE FROM webrtc_signals WHERE created_at < now() - make_interval(secs => $1)`, [SIGNAL_TTL_SECONDS]), sql.query(`DELETE FROM webrtc_peers WHERE last_seen < now() - make_interval(secs => $1)`, [PEER_TTL_SECONDS])]);
}
function json$1(body, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"content-type": "application/json",
			"cache-control": "no-store"
		}
	});
}
async function sqlClient() {
	const { getSql } = await import("./db-BvSZTbFC.mjs");
	return getSql();
}
async function handleGet(url) {
	const parsed = object({
		room: ID,
		peer: ID,
		name: string().max(64).default(""),
		since: number$1().int().min(0).default(0)
	}).safeParse({
		room: url.searchParams.get("room"),
		peer: url.searchParams.get("peer"),
		name: url.searchParams.get("name") ?? "",
		since: url.searchParams.get("since") ?? 0
	});
	if (!parsed.success) return json$1({ error: "invalid query" }, 400);
	const { room, peer, name, since } = parsed.data;
	const sql = await sqlClient();
	await ensureSchema(sql);
	if (since === 0 || Math.random() < .02) await prune(sql);
	await touchPeer(sql, room, peer, name);
	const rows = await sql.query(`SELECT id, from_peer, kind, payload FROM webrtc_signals
     WHERE room = $1 AND to_peer = $2 AND id > $3
     ORDER BY id LIMIT 200`, [
		room,
		peer,
		since
	]);
	return json$1({
		peers: await roster(sql, room),
		signals: rows.map((r) => ({
			id: Number(r.id),
			from: r.from_peer,
			kind: r.kind,
			payload: r.payload
		}))
	});
}
async function handlePost(request) {
	let body;
	try {
		body = await request.json();
	} catch {
		return json$1({ error: "invalid JSON" }, 400);
	}
	const parsed = postSchema.safeParse(body);
	if (!parsed.success) return json$1({ error: "invalid request" }, 400);
	const msg = parsed.data;
	const sql = await sqlClient();
	await ensureSchema(sql);
	if (msg.op === "signal") await sql.query(`INSERT INTO webrtc_signals (room, to_peer, from_peer, kind, payload)
       VALUES ($1, $2, $3, $4, $5::jsonb)`, [
		msg.room,
		msg.to,
		msg.from,
		msg.kind,
		JSON.stringify(msg.payload)
	]);
	else await sql.query(`DELETE FROM webrtc_peers WHERE room = $1 AND peer_id = $2`, [msg.room, msg.peer]);
	return json$1({ ok: true });
}
async function handleSignaling(request) {
	try {
		if (request.method === "GET") return await handleGet(new URL(request.url));
		if (request.method === "POST") return await handlePost(request);
		return json$1({ error: "method not allowed" }, 405);
	} catch (error) {
		console.error("[rtc] signaling error:", error);
		return json$1({ error: "signaling failed" }, 500);
	}
}
var handle$1 = ({ request }) => handleSignaling(request);
var Route$1 = createFileRoute("/api/rtc")({ server: { handlers: {
	GET: handle$1,
	POST: handle$1
} } });
var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var SessionError = class extends Error {
	status;
	code;
	constructor(status, code, message) {
		super(message);
		this.status = status;
		this.code = code;
	}
};
function normalizeSessionCode(raw) {
	return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
}
function sanitizeSkierName(raw) {
	return raw.replace(/[\r\n\t]+/g, " ").trim().slice(0, 22) || "Skieur";
}
function randomCode() {
	const bytes = /* @__PURE__ */ new Uint8Array(4);
	crypto.getRandomValues(bytes);
	let out = "";
	for (const b of bytes) out += CODE_ALPHABET[b % 32];
	return out;
}
function randomId(prefix) {
	const bytes = /* @__PURE__ */ new Uint8Array(8);
	crypto.getRandomValues(bytes);
	let hex = "";
	for (const b of bytes) hex += b.toString(16).padStart(2, "0");
	return `${prefix}_${hex}`;
}
function randomToken() {
	const bytes = /* @__PURE__ */ new Uint8Array(18);
	crypto.getRandomValues(bytes);
	let hex = "";
	for (const b of bytes) hex += b.toString(16).padStart(2, "0");
	return hex;
}
function isoString(val) {
	if (val instanceof Date) return val.toISOString();
	return String(val);
}
function maybeIsoString(val) {
	if (val == null) return null;
	return isoString(val);
}
function mapMember(row) {
	return {
		id: row.id,
		name: row.name,
		colorIndex: Number(row.color_index) || 0,
		role: row.role === "admin" ? "admin" : "member",
		lon: row.lon == null ? null : Number(row.lon),
		lat: row.lat == null ? null : Number(row.lat),
		speed: row.speed == null ? null : Number(row.speed),
		heading: row.heading == null ? null : Number(row.heading),
		accuracy: row.accuracy == null ? null : Number(row.accuracy),
		segName: row.seg_name ?? null,
		segKind: row.seg_kind ?? null,
		gpsActive: Boolean(row.gps_active),
		lastFixAt: maybeIsoString(row.last_fix_at),
		lastSeenAt: isoString(row.last_seen_at)
	};
}
function mapPing(row) {
	return {
		id: row.id,
		memberId: row.member_id,
		memberName: row.member_name,
		colorIndex: Number(row.color_index) || 0,
		kind: row.kind,
		label: row.label,
		lon: row.lon == null ? null : Number(row.lon),
		lat: row.lat == null ? null : Number(row.lat),
		segName: row.seg_name ?? null,
		createdAt: isoString(row.created_at)
	};
}
function mapMessage(row) {
	return {
		id: row.id,
		memberId: row.member_id,
		memberName: row.member_name,
		colorIndex: Number(row.color_index) || 0,
		body: row.body,
		createdAt: isoString(row.created_at)
	};
}
async function pruneExpiredSessions(sql) {
	await sql`DELETE FROM ski_sessions WHERE expires_at < NOW()`;
}
async function requireActiveSession(sql, rawCode) {
	const code = normalizeSessionCode(rawCode);
	if (code.length !== 4) throw new SessionError(400, "INVALID_CODE", "Le code de groupe doit contenir 4 caractères.");
	const rows = await sql`
    SELECT code, admin_member_id, expires_at
    FROM ski_sessions
    WHERE code = ${code} AND expires_at > NOW()
  `;
	if (rows.length === 0) throw new SessionError(404, "SESSION_NOT_FOUND", "Aucun groupe actif avec ce code.");
	return rows[0];
}
async function requireAuthMember(sql, code, memberId, token) {
	const rows = await sql`
    SELECT * FROM ski_members
    WHERE id = ${memberId} AND session_code = ${code} AND token = ${token}
  `;
	if (rows.length === 0) throw new SessionError(401, "UNAUTHORIZED", "Session expirée ou accès invalide.");
	if (rows[0].kicked) throw new SessionError(403, "KICKED", "Tu as été retiré de ce groupe.");
	return rows[0];
}
async function getSessionPreview(sql, rawCode) {
	await pruneExpiredSessions(sql);
	const session = await requireActiveSession(sql, rawCode);
	const rows = await sql`
    SELECT COUNT(*)::int AS count
    FROM ski_members
    WHERE session_code = ${session.code} AND kicked = FALSE
  `;
	const memberCount = Number(rows[0]?.count ?? 0);
	return {
		code: session.code,
		memberCount,
		maxMembers: 8,
		full: memberCount >= 8,
		expiresAt: isoString(session.expires_at)
	};
}
async function createSession(sql, input) {
	await pruneExpiredSessions(sql);
	const name = sanitizeSkierName(input.name);
	const memberId = randomId("sk");
	const token = randomToken();
	const expiresAt = new Date(Date.now() + 864e5).toISOString();
	let code = "";
	for (let attempt = 0; attempt < 8; attempt++) {
		const candidate = randomCode();
		if ((await sql`SELECT code FROM ski_sessions WHERE code = ${candidate}`).length === 0) {
			code = candidate;
			break;
		}
	}
	if (!code) throw new SessionError(500, "CODE_GEN_FAILED", "Impossible de créer un code de groupe.");
	await sql`
    INSERT INTO ski_sessions (code, admin_member_id, expires_at)
    VALUES (${code}, ${memberId}, ${expiresAt}::timestamptz)
  `;
	await sql`
    INSERT INTO ski_members (id, session_code, token, name, color_index, role)
    VALUES (${memberId}, ${code}, ${token}, ${name}, 0, 'admin')
  `;
	return {
		code,
		memberId,
		token,
		name,
		role: "admin",
		colorIndex: 0,
		expiresAt
	};
}
async function joinSession(sql, input) {
	await pruneExpiredSessions(sql);
	const session = await requireActiveSession(sql, input.code);
	const name = sanitizeSkierName(input.name);
	const active = await sql`
    SELECT id, color_index
    FROM ski_members
    WHERE session_code = ${session.code} AND kicked = FALSE
  `;
	if (active.length >= 8) throw new SessionError(409, "SESSION_FULL", `Ce groupe est complet (maximum 8 skieurs).`);
	const usedColors = new Set(active.map((m) => Number(m.color_index)));
	let colorIndex = 0;
	for (let i = 0; i < 8; i++) if (!usedColors.has(i)) {
		colorIndex = i;
		break;
	}
	const memberId = randomId("sk");
	const token = randomToken();
	await sql`
    INSERT INTO ski_members (id, session_code, token, name, color_index, role)
    VALUES (${memberId}, ${session.code}, ${token}, ${name}, ${colorIndex}, 'member')
  `;
	return {
		code: session.code,
		memberId,
		token,
		name,
		role: "member",
		colorIndex,
		expiresAt: isoString(session.expires_at)
	};
}
async function syncSession(sql, input) {
	const session = await requireActiveSession(sql, input.code);
	const member = await requireAuthMember(sql, session.code, input.memberId, input.token);
	const fix = input.fix;
	if (input.gpsActive && fix && Number.isFinite(fix.lon) && Number.isFinite(fix.lat)) await sql`
      UPDATE ski_members
      SET lon = ${fix.lon},
          lat = ${fix.lat},
          speed = ${fix.speed ?? null},
          heading = ${fix.heading ?? null},
          accuracy = ${fix.accuracy ?? null},
          seg_name = ${fix.segName ?? null},
          seg_kind = ${fix.segKind ?? null},
          gps_active = TRUE,
          last_fix_at = NOW(),
          last_seen_at = NOW()
      WHERE id = ${member.id}
    `;
	else await sql`
      UPDATE ski_members
      SET gps_active = ${Boolean(input.gpsActive)},
          last_seen_at = NOW()
      WHERE id = ${member.id}
    `;
	const [members, pings, messages] = await Promise.all([
		sql`
      SELECT * FROM ski_members
      WHERE session_code = ${session.code} AND kicked = FALSE
      ORDER BY role DESC, color_index ASC, name ASC
    `,
		sql`
      SELECT id, member_id, member_name, color_index, kind, label, lon, lat, seg_name, created_at
      FROM ski_pings
      WHERE session_code = ${session.code}
      ORDER BY created_at DESC
      LIMIT 25
    `,
		sql`
      SELECT id, member_id, member_name, color_index, body, created_at
      FROM ski_messages
      WHERE session_code = ${session.code}
      ORDER BY created_at DESC
      LIMIT 60
    `
	]);
	return {
		code: session.code,
		expiresAt: isoString(session.expires_at),
		serverTime: (/* @__PURE__ */ new Date()).toISOString(),
		me: {
			id: member.id,
			role: member.role === "admin" ? "admin" : "member",
			colorIndex: Number(member.color_index) || 0
		},
		members: members.map(mapMember),
		pings: pings.map(mapPing),
		messages: messages.reverse().map(mapMessage)
	};
}
var VALID_PING_KINDS = /* @__PURE__ */ new Set([
	"meet",
	"resto",
	"pause",
	"lift",
	"help"
]);
async function sendPing(sql, input) {
	const session = await requireActiveSession(sql, input.code);
	const member = await requireAuthMember(sql, session.code, input.memberId, input.token);
	const kind = VALID_PING_KINDS.has(input.kind) ? input.kind : "meet";
	const label = input.label.replace(/[\r\n\t]+/g, " ").trim().slice(0, 80) || "Rejoins-moi ici";
	const id = randomId("pg");
	const lon = input.lon != null && Number.isFinite(input.lon) ? input.lon : member.lon;
	const lat = input.lat != null && Number.isFinite(input.lat) ? input.lat : member.lat;
	const segName = input.segName ?? member.seg_name ?? null;
	return mapPing((await sql`
    INSERT INTO ski_pings (id, session_code, member_id, member_name, color_index, kind, label, lon, lat, seg_name)
    VALUES (${id}, ${session.code}, ${member.id}, ${member.name}, ${member.color_index}, ${kind}, ${label}, ${lon}, ${lat}, ${segName})
    RETURNING id, member_id, member_name, color_index, kind, label, lon, lat, seg_name, created_at
  `)[0]);
}
async function sendMessage(sql, input) {
	const session = await requireActiveSession(sql, input.code);
	const member = await requireAuthMember(sql, session.code, input.memberId, input.token);
	const body = input.body.replace(/\r\n/g, "\n").trim().slice(0, 400);
	if (!body) throw new SessionError(400, "EMPTY_MESSAGE", "Le message est vide.");
	return mapMessage((await sql`
    INSERT INTO ski_messages (id, session_code, member_id, member_name, color_index, body)
    VALUES (${randomId("msg")}, ${session.code}, ${member.id}, ${member.name}, ${member.color_index}, ${body})
    RETURNING id, member_id, member_name, color_index, body, created_at
  `)[0]);
}
async function kickMember(sql, input) {
	const session = await requireActiveSession(sql, input.code);
	const admin = await requireAuthMember(sql, session.code, input.memberId, input.token);
	if (admin.role !== "admin") throw new SessionError(403, "FORBIDDEN", "Seul l'organisateur peut retirer un skieur.");
	if (input.targetId === admin.id) throw new SessionError(400, "INVALID_TARGET", "Impossible de te retirer toi-même.");
	await sql`
    UPDATE ski_members
    SET kicked = TRUE, gps_active = FALSE
    WHERE id = ${input.targetId} AND session_code = ${session.code}
  `;
	return { ok: true };
}
async function leaveSession(sql, input) {
	const code = normalizeSessionCode(input.code);
	if (code.length !== 4) return { ok: true };
	const rows = await sql`
    SELECT * FROM ski_members
    WHERE id = ${input.memberId} AND session_code = ${code} AND token = ${input.token}
  `;
	if (rows.length === 0) return { ok: true };
	const leaving = rows[0];
	await sql`DELETE FROM ski_members WHERE id = ${leaving.id}`;
	const remaining = await sql`
    SELECT id FROM ski_members
    WHERE session_code = ${code} AND kicked = FALSE
    ORDER BY color_index ASC
  `;
	if (remaining.length === 0) await sql`DELETE FROM ski_sessions WHERE code = ${code}`;
	else if (leaving.role === "admin") {
		const nextAdminId = remaining[0].id;
		await sql`UPDATE ski_members SET role = 'admin' WHERE id = ${nextAdminId}`;
		await sql`UPDATE ski_sessions SET admin_member_id = ${nextAdminId} WHERE code = ${code}`;
	}
	return { ok: true };
}
function json(body, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store"
		}
	});
}
async function handleSessionsRequest(request, getSqlFn) {
	try {
		const sql = await getSqlFn();
		if (request.method === "GET") return json(await getSessionPreview(sql, new URL(request.url).searchParams.get("code") ?? ""));
		if (request.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
		const payload = await request.json().catch(() => null);
		if (!payload || typeof payload.action !== "string") return json({ error: "Requête invalide." }, 400);
		switch (payload.action) {
			case "create": return json(await createSession(sql, { name: String(payload.name ?? "") }), 201);
			case "join": return json(await joinSession(sql, {
				code: String(payload.code ?? ""),
				name: String(payload.name ?? "")
			}));
			case "sync": return json(await syncSession(sql, {
				code: String(payload.code ?? ""),
				memberId: String(payload.memberId ?? ""),
				token: String(payload.token ?? ""),
				gpsActive: Boolean(payload.gpsActive),
				fix: payload.fix ?? null
			}));
			case "ping": return json(await sendPing(sql, {
				code: String(payload.code ?? ""),
				memberId: String(payload.memberId ?? ""),
				token: String(payload.token ?? ""),
				kind: String(payload.kind ?? "meet"),
				label: String(payload.label ?? ""),
				lon: typeof payload.lon === "number" ? payload.lon : null,
				lat: typeof payload.lat === "number" ? payload.lat : null,
				segName: typeof payload.segName === "string" ? payload.segName : null
			}), 201);
			case "message": return json(await sendMessage(sql, {
				code: String(payload.code ?? ""),
				memberId: String(payload.memberId ?? ""),
				token: String(payload.token ?? ""),
				body: String(payload.body ?? "")
			}), 201);
			case "kick": return json(await kickMember(sql, {
				code: String(payload.code ?? ""),
				memberId: String(payload.memberId ?? ""),
				token: String(payload.token ?? ""),
				targetId: String(payload.targetId ?? "")
			}));
			case "leave": return json(await leaveSession(sql, {
				code: String(payload.code ?? ""),
				memberId: String(payload.memberId ?? ""),
				token: String(payload.token ?? "")
			}));
			default: return json({ error: "Action inconnue." }, 400);
		}
	} catch (err) {
		if (err instanceof SessionError) return json({
			error: err.message,
			code: err.code
		}, err.status);
		console.error("[api/sessions]", err);
		return json({ error: "Erreur serveur temporaire. Réessaie dans un instant." }, 500);
	}
}
var handle = ({ request }) => handleSessionsRequest(request, getSql);
var Route = createFileRoute("/api/sessions")({ server: { handlers: {
	GET: handle,
	POST: handle
} } });
var rootRouteChildren = {
	IndexRoute: Route$2.update({
		id: "/",
		path: "/",
		getParentRoute: () => Route$3
	}),
	ApiRtcRoute: Route$1.update({
		id: "/api/rtc",
		path: "/api/rtc",
		getParentRoute: () => Route$3
	}),
	ApiSessionsRoute: Route.update({
		id: "/api/sessions",
		path: "/api/sessions",
		getParentRoute: () => Route$3
	})
};
var routeTree = Route$3._addFileChildren(rootRouteChildren)._addFileTypes();
var router_exports = /* @__PURE__ */ __exportAll({ getRouter: () => getRouter });
function getRouter() {
	return createRouter({
		routeTree,
		rewrite: previewPathRewrite(),
		defaultErrorComponent: AppErrorComponent
	});
}
export { getSql as i, router_exports as t };
