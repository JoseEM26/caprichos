import { FormEvent, useState } from 'react';
import { Boton } from '../../comun/Boton';
import { ModalFormulario } from '../../comun/ModalFormulario';
import { errorCelular } from './ModalCorregirCliente';
import { pedidosApi } from './pedidosApi';

/** «Vincular al cliente»: liga un pedido sin cliente a la cuenta de ese celular (solo cuentas ya creadas). */
export function ModalVincularCliente({ pedidoId, codigo, alCerrar, alVincular }: {
  pedidoId: string;
  codigo: string;
  alCerrar: () => void;
  alVincular: (mensaje: string) => void;
}) {
  const [celular, setCelular] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const err = errorCelular(celular);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (err || enviando) return;
    setEnviando(true);
    setError('');
    try {
      const r = await pedidosApi.vincularCliente(pedidoId, celular);
      alVincular(r.puntos?.texto ?? 'Pedido vinculado al cliente.');
    } catch (ex) {
      setError(ex instanceof Error && ex.message ? ex.message : 'No se pudo vincular el pedido.');
      setEnviando(false);
    }
  };

  return (
    <ModalFormulario
      titulo="Vincular al cliente"
      sucio={celular.length > 0}
      bloqueado={enviando}
      alCerrar={alCerrar}
      alEnviar={enviar}
      pie={
        <>
          <Boton variante="secundario" tamano="grande" type="button" onClick={alCerrar} deshabilitado={enviando}>Cancelar</Boton>
          <Boton tamano="grande" type="submit" deshabilitado={!!err || enviando}>{enviando ? 'Vinculando…' : 'Confirmar'}</Boton>
        </>
      }
    >
      <p style={{ margin: '0 0 12px' }}>Pedido {codigo}. Escribe el celular del cliente que ya tiene cuenta.</p>
      <label htmlFor="vc-celular" style={{ display: 'block', fontWeight: 700, marginBottom: 6 }}>Celular del cliente</label>
      <input
        id="vc-celular"
        value={celular}
        onChange={(e) => setCelular(e.target.value.replace(/[\s-]/g, ''))}
        inputMode="numeric"
        maxLength={12}
        placeholder="9XXXXXXXX"
        aria-invalid={!!err && celular.length > 0}
        autoComplete="off"
        autoFocus
        style={{ width: '100%', minHeight: 44, fontSize: 16, padding: '0 12px', boxSizing: 'border-box' }}
      />
      {celular.length > 0 && err && <p role="alert" style={{ color: '#b42318', margin: '6px 0 0' }}>{err}</p>}
      {error && <p role="alert" style={{ color: '#b42318', margin: '6px 0 0' }}>{error}</p>}
    </ModalFormulario>
  );
}
