import { handleApi } from '../lib/api';
const worker = { fetch: handleApi };
export default worker;
