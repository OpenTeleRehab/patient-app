// Only the fields the app reads; the backend sends more
export type Therapist = {
  id: number;
  identity?: string;
  first_name: string;
  last_name: string;
  email?: string | null;
  phone?: string | null;
  dial_code?: string | null;
  profession_id?: number | null;
  clinic_id?: number | null;
  phc_service_id?: number | null;
  chat_user_id?: string | null;
};

export type PhcWorker = Therapist;
