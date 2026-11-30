import { useTranslation } from 'react-i18next';

import { HtmlDocumentScreen } from '@/components/html-document-screen';
import { useGetTermsOfServiceQuery } from '@/store/api/user-api';
import { useAppSelector } from '@/store/hooks';
import { selectTermsOfService } from '@/store/static-page-slice';
import { selectLanguageId } from '@/store/translation-slice';

export default function TermsAndConditionsScreen() {
  const { t } = useTranslation();
  const languageId = useAppSelector(selectLanguageId);
  const { currentData, isFetching } = useGetTermsOfServiceQuery(languageId);
  const saved = useAppSelector(selectTermsOfService);
  const terms = currentData ?? saved;

  return (
    <HtmlDocumentScreen
      readAloud
      html={terms?.content}
      isLoading={!terms && isFetching}
      notFoundText={t('term.of.service.not_found')}
      title={t('menu.tc')}
    />
  );
}
