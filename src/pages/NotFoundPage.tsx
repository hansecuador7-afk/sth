import { Link } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="not-found">
      <img src="./icons/icon-192.png" alt="" width={110} height={110} />
      <span className="eyebrow">404</span>
      <h1>Este sticker no existe.</h1>
      <p>
        La página que buscas se perdió entre el carrete y el chat. Vuelve al inicio o crea uno nuevo.
      </p>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Link to="/" className="btn btn-secondary">
          <ArrowLeft size={16} />
          Volver al inicio
        </Link>
        <Link to="/import" className="btn btn-primary">
          <Plus size={16} />
          Crear un sticker
        </Link>
      </div>
    </div>
  );
}
