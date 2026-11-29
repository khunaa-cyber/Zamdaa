import { Alert } from 'react-native';

import { AppButton } from './AppButton';

export function SOSButton() {
  return (
    <AppButton
      title="SOS · Тусламж"
      variant="danger"
      onPress={() => Alert.alert(
        'Демо SOS',
        'Демо горим тул яаралтай тусламжийн байгууллагад автоматаар мэдэгдэл илгээхгүй. Бодит аюултай үед 102 эсвэл 103 дугаарт өөрөө залгана уу.',
      )}
    />
  );
}
