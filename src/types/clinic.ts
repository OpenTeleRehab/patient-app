export type Clinic = {
  id: number;
  name: string;
  identity?: string;
  phone?: string | null;
  dial_code?: string | null;
  region_id?: number | null;
  province_id?: number | null;
  country_id?: number | null;
};
