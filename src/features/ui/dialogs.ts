import { Alert, Platform } from 'react-native';

/**
 * Cross-platform notices. React Native Web's Alert.alert is a no-op, so flows that
 * relied on Alert buttons (reject, finish, pay) silently stopped on the web.
 */
export function showNotice(title: string, message: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.alert(`${title}\n\n${message}`);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [{ text: 'Ойлголоо', onPress: () => resolve() }], { cancelable: true, onDismiss: () => resolve() });
  });
}

export function confirmAction(title: string, message: string, confirmLabel = 'Баталгаажуулах'): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(typeof window === 'undefined' ? true : window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Цуцлах', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
