import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'sesion_usuario',
  seccion: 'personas',
  claves: ['id_sesion'],
  visibles: ['id_sesion', 'id_usuario', 'creado_en', 'expira_en', 'revocada_en', 'familia', 'refresh_usado_en'],
  editables: [],
  alta: false,
  baja: null,
});
