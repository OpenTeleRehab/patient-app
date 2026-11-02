export type PhcService = {
  id: number;
  name: string;
  identity: string;
  phone_number?: string | null;
  dial_code?: string | null;
  region_id?: number | null;
  province_id?: number | null;
  country_id?: number | null;
};
