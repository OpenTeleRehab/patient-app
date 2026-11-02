import { useTranslation } from 'react-i18next';

import { HtmlDocumentScreen } from '@/components/html-document-screen';
import { useGetPrivacyPolicyQuery } from '@/store/api/user-api';
import { useAppSelector } from '@/store/hooks';
import { selectLanguageId } from '@/store/translation-slice';

export default function PrivacyPolicyDetailScreen() {
  const { t } = useTranslation();
  const languageId = useAppSelector(selectLanguageId);
  const { data, isLoading } = useGetPrivacyPolicyQuery(languageId);

  return (
    <HtmlDocumentScreen
      readAloud
      html={data?.content}
      isLoading={isLoading}
      notFoundText={t('privacy.policy.not_found')}
      title={t('privacy.policy.detail')}
    />
  );
}
