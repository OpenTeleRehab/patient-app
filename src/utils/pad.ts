// Zero-pad a number to two digits (date / time parts, timestamps)
export const pad = (value: number) => String(value).padStart(2, '0');
