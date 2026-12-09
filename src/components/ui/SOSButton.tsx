import { showNotice } from '@/features/ui/dialogs';

import { AppButton } from './AppButton';

export function SOSButton() {
  return (
    <AppButton
      title="SOS · Тусламж"
      variant="danger"
      onPress={() => {
        void showNotice(
          'Демо SOS',
          'Демо горим тул яаралтай тусламжийн байгууллагад автоматаар мэдэгдэл илгээхгүй. Бодит аюултай үед 102 эсвэл 103 дугаарт өөрөө залгана уу.',
        );
      }}
    />
  );
}
