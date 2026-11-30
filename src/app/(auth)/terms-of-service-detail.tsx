import { useTranslation } from 'react-i18next';

import { HtmlDocumentScreen } from '@/components/html-document-screen';
import { useGetTermsOfServiceQuery } from '@/store/api/user-api';
import { useAppSelector } from '@/store/hooks';
import { selectLanguageId } from '@/store/translation-slice';

export default function TermsOfServiceDetailScreen() {
  const { t } = useTranslation();
  const languageId = useAppSelector(selectLanguageId);
  const { data, isLoading } = useGetTermsOfServiceQuery(languageId);

  return (
    <HtmlDocumentScreen
      readAloud
      html={data?.content}
      isLoading={isLoading}
      notFoundText={t('term.of.service.not_found')}
      title={t('term.of.service.detail')}
    />
  );
}
