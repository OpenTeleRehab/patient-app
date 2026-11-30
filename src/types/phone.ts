export type PhoneLookup = {
  phone: string;
  clinic_id: number;
  service_type?: string;
  sub_domain: string;
  patient_api_url: string;
  therapist_api_url: string;
  admin_api_url: string;
  chat_api_url: string;
  chat_websocket_url: string;
};
