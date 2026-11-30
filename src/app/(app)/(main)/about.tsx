import { useTranslation } from 'react-i18next';

import { StaticPageScreen } from '@/components/static-page-screen';
import { useGetAboutPageQuery } from '@/store/api/static-page-api';
import { useAppSelector } from '@/store/hooks';
import { selectAboutPage } from '@/store/static-page-slice';
import { selectLanguageId } from '@/store/translation-slice';

export default function AboutScreen() {
  const { t } = useTranslation();
  const languageId = useAppSelector(selectLanguageId);
  const { currentData, isFetching } = useGetAboutPageQuery(languageId);
  const saved = useAppSelector(selectAboutPage);
  const page = currentData ?? saved;

  return <StaticPageScreen showAppVersion isLoading={!page && isFetching} page={page} title={t('menu.about.app')} />;
}
