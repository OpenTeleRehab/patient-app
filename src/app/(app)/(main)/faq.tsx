import { useTranslation } from 'react-i18next';

import { StaticPageScreen } from '@/components/static-page-screen';
import { useGetFaqPageQuery } from '@/store/api/static-page-api';
import { useAppSelector } from '@/store/hooks';
import { selectFaqPage } from '@/store/static-page-slice';
import { selectLanguageId } from '@/store/translation-slice';

export default function FaqScreen() {
  const { t } = useTranslation();
  const languageId = useAppSelector(selectLanguageId);
  const { currentData, isFetching } = useGetFaqPageQuery(languageId);
  const saved = useAppSelector(selectFaqPage);
  const page = currentData ?? saved;

  return <StaticPageScreen isLoading={!page && isFetching} page={page} title={t('menu.faq')} />;
}
