import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { createWorkspace } from './cloud-workspace.js';

const CONFIG_KEY = 'muebles-supabase-public-config-v1';
function Action({ children, onPress, disabled, secondary }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[a.button, secondary && a.secondary, disabled && { opacity: .6 }]}><Text style={{ color: secondary ? '#174c3c' : '#fff', fontSize: 16, fontWeight: '600' }}>{children}</Text></Pressable>;
}
function Input({ label, value, onChange, password, email, onSubmit }) {
  return <View style={a.field}><Text style={a.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} secureTextEntry={password} inputMode={email ? 'email' : 'text'} autoCapitalize={email || password ? 'none' : 'words'} autoComplete={email ? 'email' : password ? 'current-password' : 'name'} onSubmitEditing={onSubmit} style={a.input} /></View>;
}
export function authMessage(error) {
  const text = error?.message ?? '';
  if (/invalid login credentials/i.test(text)) return 'Correo o contraseña incorrectos.';
  if (/email not confirmed/i.test(text)) return 'Confirma tu correo antes de iniciar sesión.';
  if (/already registered/i.test(text)) return 'Este correo ya está registrado. Inicia sesión.';
  if (/rate|too many|seconds/i.test(text)) return 'Se hicieron varios intentos. Espera un momento y vuelve a intentarlo.';
  if (/fetch|network|timeout/i.test(text)) return 'No se pudo conectar con Supabase. Comprueba tu conexión.';
  return text || 'No se pudo completar la operación.';
}
function Login({ client }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [visible, setVisible] = useState(false);
  const switchMode = next => { if (busy) return; setMode(next); setError(''); setMessage(''); setPassword(''); setConfirm(''); };
  const submit = async () => {
    if (busy) return;
    setError(''); setMessage('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Escribe un correo válido.'); return; }
    if (!password) { setError('Escribe tu contraseña.'); return; }
    if (mode === 'register' && (name.trim().length < 2 || name.trim().length > 100)) { setError('Escribe tu nombre completo, entre 2 y 100 caracteres.'); return; }
    if (mode === 'register' && password.length < 8) { setError('Usa una contraseña de al menos 8 caracteres.'); return; }
    if (mode === 'register' && password !== confirm) { setError('Las contraseñas no coinciden.'); return; }
    setBusy(true);
    try {
      const { data, error } = mode === 'login'
        ? await client.auth.signInWithPassword({ email: email.trim(), password })
        : await client.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() }, emailRedirectTo: location.origin + '/' } });
      if (error) throw error;
      setPassword(''); setConfirm('');
      if (mode === 'register' && !data.session) { setMode('login'); setMessage('Revisa tu correo para confirmar la cuenta. Después podrás iniciar sesión.'); }
    } catch (e) { setError(authMessage(e)); } finally { setBusy(false); }
  };
  return <View style={a.screen}><View style={a.card}>
    <Text style={a.brand}>M / E</Text><Text style={a.title}>Muebles Esperanza</Text><Text style={a.subtitle}>Tu taller, en un solo lugar.</Text>
    <View accessibilityRole="tablist" style={a.tabs}>{[['login', 'Iniciar sesión'], ['register', 'Registrarse']].map(([key, label]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: mode === key }} disabled={busy} onPress={() => switchMode(key)} style={[a.tab, mode === key && a.activeTab]}><Text style={{ color: mode === key ? '#fff' : '#174c3c', fontSize: 16 }}>{label}</Text></Pressable>)}</View>
    {mode === 'register' && <Input label="Nombre completo" value={name} onChange={setName} />}
    <Input label="Correo electrónico" email value={email} onChange={setEmail} />
    <Input label="Contraseña" password={!visible} value={password} onChange={setPassword} onSubmit={submit} />
    {mode === 'register' && <Input label="Confirmar contraseña" password={!visible} value={confirm} onChange={setConfirm} onSubmit={submit} />}
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: visible }} onPress={() => setVisible(!visible)}><Text style={a.label}>{visible ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}</Text></Pressable>
    {!!error && <Text accessibilityRole="alert" style={a.error}>{error}</Text>}
    {!!message && <Text accessibilityLiveRegion="polite" style={a.message}>{message}</Text>}
    <Action disabled={busy} onPress={submit}>{busy ? 'Procesando…' : mode === 'login' ? 'Entrar al taller' : 'Crear cuenta'}</Action>
    <Text style={a.note}>El registro y el acceso requieren conexión. Una vez abierta tu cuenta, los cambios se guardan también en este dispositivo para sincronizarlos con Supabase.</Text>
  </View></View>;
}
function AccountWorkspace({ client, session, children }) {
  const [result] = useState(() => { try { return { workspace: createWorkspace(client, session.user.id) }; } catch (e) { return { error: e.message }; } });
  if (result.error) return <View style={a.screen}><View style={a.card}><Text accessibilityRole="alert">No se pudo abrir la copia local de esta cuenta: {result.error}</Text><Action onPress={() => client.auth.signOut({ scope: 'local' })}>Cerrar sesión</Action></View></View>;
  return <ConnectedWorkspace client={client} session={session} workspace={result.workspace}>{children}</ConnectedWorkspace>;
}
function ConnectedWorkspace({ client, session, workspace, children }) {
  const state = useSyncExternalStore(workspace.subscribe, workspace.getSnapshot);
  const [confirmCloud, setConfirmCloud] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    workspace.start();
    const online = () => workspace.sync();
    addEventListener('online', online);
    return () => { workspace.stop(); removeEventListener('online', online); };
  }, [workspace]);
  const logout = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { const { error } = await client.auth.signOut({ scope: 'local' }); if (error) throw error; }
    catch (e) { setError(authMessage(e)); } finally { setBusy(false); }
  };
  const useCloud = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { await workspace.useCloud(); setConfirmCloud(false); setGeneration(v => v + 1); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const label = { loading: 'Abriendo datos…', syncing: 'Sincronizando…', synced: 'Guardado en Supabase', pending: 'Cambios pendientes', offline: 'Sin conexión · copia local', error: 'Sincronización pendiente', conflict: 'Conflicto de versiones' }[state.status];
  return <>
    <View style={a.account}><View style={{ flex: 1, gap: 4 }}><Text style={a.label}>{session.user.user_metadata?.full_name || session.user.email}</Text><Text>{label}</Text></View><Action secondary disabled={busy} onPress={() => workspace.sync()}>Sincronizar</Action><Action secondary disabled={busy} onPress={() => state.pending ? setConfirmExit(true) : logout()}>Cerrar sesión</Action></View>
    {!!(state.error || error) && <View style={a.banner}><Text accessibilityRole="alert">{error || state.error}</Text>{state.status === 'conflict' && <><Text>Tu copia sigue disponible para descargarla desde Datos y respaldo. Puedes cargar la nube para continuar.</Text><Action secondary disabled={busy} onPress={() => setConfirmCloud(true)}>Cargar versión de Supabase</Action></>}</View>}
    {confirmCloud && <View style={a.banner}><Text>Se reemplazará la copia local de esta cuenta por la versión de Supabase. Descarga primero un respaldo si necesitas conservar cambios pendientes.</Text><Action disabled={busy} onPress={useCloud}>Confirmar carga de la nube</Action><Action secondary onPress={() => setConfirmCloud(false)}>Cancelar carga</Action></View>}
    {confirmExit && <View style={a.banner}><Text>Hay cambios pendientes. Seguirán guardados en este navegador para sincronizarlos al volver a entrar con esta misma cuenta.</Text><Action disabled={busy} onPress={logout}>Salir y conservar pendientes</Action><Action secondary onPress={() => setConfirmExit(false)}>Seguir trabajando</Action></View>}
    {state.status === 'loading' ? <View style={a.screen}><Text>Abriendo tu espacio de trabajo…</Text></View> : children(workspace, generation)}
  </>;
}
export function AuthGate({ children }) {
  const [state, setState] = useState({ loading: true });
  const [session, setSession] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ loading: true });
    (async () => {
      let config;
      try {
        const response = await fetch(new URL('api/config', location.href), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error('No se pudo consultar la configuración.');
        config = await response.json();
        localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
      } catch (e) {
        const cached = localStorage.getItem(CONFIG_KEY);
        if (!cached) throw e;
        config = JSON.parse(cached);
      }
      if (!active) return;
      if (!config.configured) { setState({ local: true }); return; }
      if (!/^https:\/\//.test(config.url) || !config.publishableKey) throw new Error('Configuración de Supabase incompleta.');
      const { createClient } = await import('@supabase/supabase-js');
      if (!active) return;
      const client = createClient(config.url, config.publishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
        global: { fetch: (url, options = {}) => fetch(url, { ...options, signal: AbortSignal.any([...(options.signal ? [options.signal] : []), AbortSignal.timeout(12000)]) }) },
      });
      setState({ client });
    })().catch(e => { if (active) setState({ error: e.message }); });
    return () => { active = false; };
  }, [retry]);
  useEffect(() => {
    if (!state.client) return;
    let active = true; let changed = false;
    setSessionReady(false); setSessionError('');
    const { data: { subscription } } = state.client.auth.onAuthStateChange((event, next) => { if (active) { changed = true; setSession(next); setSessionReady(true); } });
    state.client.auth.getSession().then(({ data, error }) => {
      if (!active || changed) return;
      if (error) setSessionError(authMessage(error));
      setSession(data?.session ?? null); setSessionReady(true);
    }).catch(e => { if (active && !changed) { setSessionError(authMessage(e)); setSessionReady(true); } });
    return () => { active = false; subscription.unsubscribe(); };
  }, [state.client]);
  if (state.local) return children(null, 0);
  if (state.loading || (state.client && !sessionReady)) return <View style={a.screen}><Text style={a.title}>Muebles Esperanza</Text><Text>Preparando el acceso…</Text></View>;
  if (state.error || sessionError) return <View style={a.screen}><View style={a.card}><Text accessibilityRole="alert">{state.error || sessionError}</Text><Action onPress={() => setRetry(v => v + 1)}>Reintentar conexión</Action></View></View>;
  if (!session) return <Login client={state.client} />;
  return <AccountWorkspace key={session.user.id} client={state.client} session={session}>{children}</AccountWorkspace>;
}
const a = StyleSheet.create({
  screen: { minHeight: '100vh', backgroundColor: '#edf2ee', justifyContent: 'center', alignItems: 'center', padding: 20, gap: 16 },
  card: { width: '100%', maxWidth: 470, backgroundColor: '#fff', padding: 28, borderRadius: 16, gap: 18, borderWidth: 1, borderColor: '#ccd9d0' },
  brand: { fontSize: 28, letterSpacing: 4, color: '#a06b28', fontWeight: '800' }, title: { fontSize: 29, color: '#174c3c', fontWeight: '700' }, subtitle: { fontSize: 17, color: '#52695b' },
  field: { gap: 8 }, label: { fontSize: 16, fontWeight: '600', color: '#174c3c' }, input: { borderWidth: 1, borderColor: '#9fb3a7', padding: 12, minHeight: 46, borderRadius: 7, fontSize: 16 },
  tabs: { flexDirection: 'row', gap: 8 }, tab: { flex: 1, alignItems: 'center', padding: 13, borderRadius: 7, backgroundColor: '#edf3ef' }, activeTab: { backgroundColor: '#174c3c' },
  button: { padding: 12, minHeight: 44, borderRadius: 7, backgroundColor: '#174c3c', alignItems: 'center', justifyContent: 'center' }, secondary: { backgroundColor: '#e5eee7' },
  error: { backgroundColor: '#fff0ed', color: '#8b231e', padding: 12, lineHeight: 23 }, message: { color: '#174c3c', backgroundColor: '#e5eee7', padding: 12, lineHeight: 23 },
  note: { fontSize: 14, lineHeight: 21, color: '#536b5c' }, account: { backgroundColor: '#fff', padding: 16, gap: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', borderBottomWidth: 1, borderColor: '#ccd9d0' }, banner: { padding: 20, backgroundColor: '#fff4df', gap: 14 },
});
