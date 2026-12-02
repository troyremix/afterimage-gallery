import { handleApi } from '../lib/api';
export default {fetch(request:Request,env:any){return handleApi(request,env)}};
