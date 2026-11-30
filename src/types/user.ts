import type { UserType } from '@/store/session-slice';

// Only the fields the app reads; the backend sends more
export type Profile = {
  id: number;
  type?: UserType;
  identity: string;
  first_name: string;
  last_name: string;
  title?: string;
  gender?: string;
  date_of_birth?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  country_id: number;
  clinic_id?: number | null;
  region_id?: number | null;
  province_id?: number | null;
  phc_service_id?: number | null;
  profession_id?: number | null;
  language_id?: number | null;
  language_code?: string | null;
  therapist_id?: number | null;
  phc_worker_id?: number | null;
  secondary_therapists?: number[];
  supplementary_phc_workers?: number[];
  kid_theme?: number;
  show_guidance?: boolean;
  term_and_condition_id?: number | null;
  privacy_and_policy_id?: number | null;
  chat_user_id?: string | null;
  chat_password?: string | null;
};

export type ProfileUpdate = Partial<
  Pick<
    Profile,
    'first_name' | 'last_name' | 'gender' | 'date_of_birth' | 'language_id' | 'language_code' | 'profession_id'
  >
>;

export type PatientLoginResponse = {
  token: string;
  profile: Profile;
};

export type HealthWorkerLoginResponse = {
  access_token: string;
};

// `content` is HTML
export type TermsDocument = {
  id: number;
  content: string;
  version?: string;
  effective_date?: string;
};

export type ChangePasswordPayload = {
  current_password: string;
  new_password: string;
  confirm_new_password?: string;
};
