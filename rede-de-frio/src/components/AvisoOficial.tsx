import './aviso.css';

/** RN015: aviso de que o sistema é apoio à gestão e não tem valor de registro oficial. */
export default function AvisoOficial() {
  return (
    <p className="aviso-oficial">
      Ferramenta de apoio à gestão do estoque de vacinas. Não substitui o SI-PNI nem o e-SUS APS,
      e seus dados não têm valor de registro oficial.
    </p>
  );
}
