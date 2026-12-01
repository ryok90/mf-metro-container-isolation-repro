import { StyleSheet, Text, View } from 'react-native';

export default function Card() {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Remote (repro_remote, :8082)</Text>
      <Text>The remote's component rendered.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, padding: 16, gap: 8, backgroundColor: '#e6f4ea' },
  title: { fontSize: 16, fontWeight: '600' },
});
