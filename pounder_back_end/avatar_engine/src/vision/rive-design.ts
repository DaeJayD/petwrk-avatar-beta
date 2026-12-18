import Ajv from 'ajv';
import {riveDesignSchema,normalizeRiveDesign,type RiveDesign} from '../shared/rive-design';
const valid=new Ajv({strict:false}).compile(riveDesignSchema);
export function validateRiveDesign(input:unknown):RiveDesign{
  if(!valid(input))throw new Error('Invalid Rive design parameters or regional markings.');
  return normalizeRiveDesign(input as RiveDesign);
}
