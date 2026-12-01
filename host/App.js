import { StatusBar } from 'expo-status-bar';
import { Component, lazy, Suspense, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

const RemoteCard = lazy(() => import('repro_remote/Card'));

class RemoteBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error === null) return this.props.children;

    return (
      <View style={[styles.card, styles.failed]}>
        <Text style={styles.title}>The remote failed to load</Text>
        <Text style={styles.message}>{String(this.state.error.message ?? this.state.error)}</Text>
      </View>
    );
  }
}

// Rendered once the remote's component has loaded: the host's own import(), after the remote's
// entry bundle has run. host-chunk.js is served by the host's dev server (:8081).
function HostChunk() {
  const [result, setResult] = useState({ status: 'loading…' });

  useEffect(() => {
    import('./host-chunk').then(
      (module) => setResult({ status: module.default }),
      (error) => setResult({ status: 'failed', error: error.message }),
    );
  }, []);

  return (
    <View style={[styles.card, result.error ? styles.failed : styles.host]}>
      <Text style={styles.title}>The host's own import()</Text>
      <Text>{result.status}</Text>
      {result.error ? <Text style={styles.message}>{result.error}</Text> : null}
    </View>
  );
}

export default function App() {
  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <Text style={styles.heading}>Host (repro_host, :8081)</Text>
      <RemoteBoundary>
        <Suspense fallback={<Text>Loading the remote…</Text>}>
          <RemoteCard />
          <HostChunk />
        </Suspense>
      </RemoteBoundary>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', justifyContent: 'center', padding: 24, gap: 16 },
  heading: { fontSize: 20, fontWeight: '600' },
  card: { borderRadius: 12, padding: 16, gap: 8 },
  host: { backgroundColor: '#e8eefc' },
  failed: { backgroundColor: '#fde8e8' },
  title: { fontSize: 16, fontWeight: '600' },
  message: { fontFamily: 'Menlo', fontSize: 12 },
});
