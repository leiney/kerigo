
export const  TENANT_ID  = "EC02";
export default function ReturnHeaders(token : string){
    const headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "x-tenant-id": `${TENANT_ID}`,
        "Authorization": `Bearer ${token}`
      }; 

      return headers
}

export const QUERY_STRING = `?tenant-id=${TENANT_ID}`;
export const BASE_URL ="https://ciprop.mustsacco.co.ke"

export const HEADERS = {
  "Content-Type": "application/json",
  "Accept": "application/json",
  "x-tenant-id": TENANT_ID,
}; 


export function returnImageUrl(id?: string) {
  if (id) {
    if (typeof id === 'string' && (id.startsWith('http') || id.startsWith('data:') || id.startsWith('/'))) {
      return id;
    }
    return `${BASE_URL}/resources/download/${id}?tenant-id=${TENANT_ID}`;
  }
  return '/logo.png'; // Default image if id is not provided
}


