import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

import { formatWeight } from './src/logic/units';

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>EATOFALL</Text>
      <Text>Setup complete. Example weight: {formatWeight(80, 'metric')}</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
});
