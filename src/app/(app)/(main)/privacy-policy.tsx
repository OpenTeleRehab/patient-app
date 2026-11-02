import { useTranslation } from 'react-i18next';

import { HtmlDocumentScreen } from '@/components/html-document-screen';
import { useGetPrivacyPolicyQuery } from '@/store/api/user-api';
import { useAppSelector } from '@/store/hooks';
import { selectPrivacyPolicy } from '@/store/static-page-slice';
import { selectLanguageId } from '@/store/translation-slice';

export default function PrivacyPolicyScreen() {
  const { t } = useTranslation();
  const languageId = useAppSelector(selectLanguageId);
  const { currentData, isFetching } = useGetPrivacyPolicyQuery(languageId);
  const saved = useAppSelector(selectPrivacyPolicy);
  const policy = currentData ?? saved;

  return (
    <HtmlDocumentScreen
      readAloud
      html={policy?.content}
      isLoading={!policy && isFetching}
      notFoundText={t('privacy.policy.not_found')}
      title={t('menu.privacy')}
    />
  );
}
