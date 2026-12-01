# `@module-federation/metro`: a remote fails to initialize, and the host loads its own bundles from the remote

Reproduction for [module-federation/core#5327](https://github.com/module-federation/core/issues/5327) and [module-federation/core#5328](https://github.com/module-federation/core/issues/5328), two problems in `@module-federation/metro` 2.9.5. Each has its own fix in `fixes/`, applied with `./fix.sh`.

Two blank Expo SDK 58 apps (`create-expo-app --template blank`), each with a `metro.config.js` that calls `withModuleFederation`:

- `host/` is the host `repro_host`, on port 8081. It shares `react`, `react-native` and `expo-status-bar` eagerly and renders `repro_remote/Card`. Once the card has loaded, it runs an `import()` of one of its own files, `host-chunk.js`.
- `remote/` is the remote `repro_remote`, on port 8082. It exposes `./Card` and takes `react` and `react-native` from the host (`import: false`). It doesn't declare `expo-status-bar`.

Each app has an `.npmrc` with `legacy-peer-deps=true`, because `@module-federation/metro` declares Metro `^0.82.1` as a peer and Expo SDK 58 runs Metro 0.87.1.

|                                                           |                                    |
| --------------------------------------------------------- | ---------------------------------- |
| `@module-federation/metro`, `@module-federation/runtime` | 2.9.5                              |
| `expo`                                                    | 58.1.0                             |
| `react-native`                                            | 0.88.1                             |
| Runs in                                                   | Expo Go, iOS 26.4 simulator, npm   |

## Steps

```bash
(cd host && npm install)
(cd remote && npm install)
```

In two terminals:

```bash
cd remote && npm start
```

```bash
cd host && npm start   # then press i
```

`npm start` clears Metro's cache each time. Dismiss the error overlay to see the app.

## What happens

| 1. As installed | 2. After `./fix.sh 1` | 3. After `./fix.sh 2` |
|---|---|---|
| <img src="screenshots/0-unpatched.png" width="260"> | <img src="screenshots/1-remote-init-fixed.png" width="260"> | <img src="screenshots/2-both-fixed.png" width="260"> |
| `Remote container initialization failed. #RUNTIME-015` … `TypeError: undefined is not a function` | The remote renders. The host's `import()` fails: `Unable to resolve module ./host-chunk from …/remote/.` | Both load |

### 1. The remote's `init` loads shared modules it doesn't declare

The remote never renders:

```
ERROR  [Error: [ Federation Runtime ]: Remote container initialization failed. #RUNTIME-015
args: {"hostName":"repro_host","remoteName":"repro_remote","remoteEntryUrl":"http://localhost:8082/repro_remote.bundle","remoteEntryKey":"repro_remote","shareScope":"default"}
Original Error Message:
 TypeError: undefined is not a function]
```

- The host initializes the remote's container with its `default` share scope, which holds every package that any container in it shares: here `react`, `react-native` and `expo-status-bar`.
- The remote's `init` loads every package in that scope into its registry ([`remote-entry.js`](https://github.com/module-federation/core/blob/97597532a1f77a7a4f166cb45e311b5e3923c509/packages/metro-core/src/runtime/remote-entry.js#L72)):

  ```js
  await Promise.all(Object.keys(shared).map(loadSharedToRegistry));
  ```

- The remote has no shared config for `expo-status-bar`. `loadShare('expo-status-bar')` finds no provider to select for it, falls through to loading the container's own copy, and calls a `get` that doesn't exist. With 2.9.0 the same thing failed with `_targetShared.get is not a function`.

The remote only uses the shared modules it declares, and the host's runtime already loads only its own (`Object.keys(usedShared)` in [`init-host.js`](https://github.com/module-federation/core/blob/97597532a1f77a7a4f166cb45e311b5e3923c509/packages/metro-core/src/runtime/init-host.js#L41)).

`./fix.sh 1` applies [`fixes/1-remote-init-shared.patch`](fixes/1-remote-init-shared.patch) to the installed package of both apps: `init` loads only the packages in the scope that the remote declares. Restart both servers.

### 2. The host's `import()` goes to the remote's dev server

The remote renders, and the host's own `import('./host-chunk')` fails:

```
Unable to resolve module ./host-chunk from /…/mf-metro-container-isolation-repro/remote/.:
```

The host asked the remote's dev server (:8082) for its own file.

- Metro starts every entry bundle with a prelude that declares `var __METRO_GLOBAL_PREFIX__='<name>'` (`metro/src/lib/getPreludeCode.js`). A bundle runs as a script in the global scope, so that is one global, and the entry bundle that ran last sets it for every bundle: after `repro_remote.bundle` runs, the host reads `'repro_remote'` too.
- Code that reads it when it's called, rather than when its bundle runs, then acts for the remote:
  - Metro's `asyncRequire` takes its loader from `` global[`${__METRO_GLOBAL_PREFIX__}__loadBundleAsync`] `` (`metro-runtime/src/modules/asyncRequire.js`), so the host's `import()` calls the remote's loader.
  - The federation loader looks up `__FEDERATION__.__NATIVE__[__METRO_GLOBAL_PREFIX__]` for the origin and for the split bundle's shared and remote dependencies ([`asyncRequire.ts`](https://github.com/module-federation/core/blob/97597532a1f77a7a4f166cb45e311b5e3923c509/packages/metro-core/src/modules/asyncRequire.ts#L81)). `getDevServer.ts`, `metroCorePlugin.ts` (`loadEntry`) and `remote-hmr.js` read it the same way.

This doesn't depend on problem 1. Without `./fix.sh 1`, remove `'expo-status-bar'` from `shared` in `host/metro.config.js` and restart both servers: the remote renders and the host's `import()` fails the same way.

`./fix.sh 2` applies [`fixes/2-global-prefix.patch`](fixes/2-global-prefix.patch): the plugin's Babel plugin replaces each `__METRO_GLOBAL_PREFIX__` identifier it reads with the bundle's own name, which is also the `globalPrefix` the plugin gives Metro for that bundle. `global.__METRO_GLOBAL_PREFIX__` is left as it is. Restart both servers.

Both problems were seen here in development only. The code involved also runs in a release build and outside Expo, which this reproduction doesn't cover.

## The patch on `expo`

`host/package.json` has a `postinstall` that applies [`fixes/0-expo-hmr-client.patch`](fixes/0-expo-hmr-client.patch) to `expo`. It is unrelated to the two problems above and is there so they can be seen: without it, the host's dev server exits with `UnableToResolveError` as soon as the app loads a bundle from the remote's server. That fix is proposed in [expo/expo#54315](https://github.com/expo/expo/pull/54315).
