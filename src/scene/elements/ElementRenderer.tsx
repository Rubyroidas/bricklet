import { memo } from 'react';
import { useEditor } from '../../store/editorStore';
import { isSolidType } from '../../types';
import { ArrowLine } from './ArrowLine';
import { FreehandLine } from './FreehandLine';
import { SolidMesh } from './SolidMesh';
import { TextLabel } from './TextLabel';

const ElementById = memo(function ElementById({ id }: { id: string }) {
  const type = useEditor((s) => s.elements[id]?.type);
  if (!type) return null;
  if (isSolidType(type)) return <SolidMesh id={id} />;
  if (type === 'arrow') return <ArrowLine id={id} />;
  if (type === 'text') return <TextLabel id={id} />;
  return <FreehandLine id={id} />;
});

export function ElementRenderer() {
  const order = useEditor((s) => s.order);
  return (
    <>
      {order.map((id) => (
        <ElementById key={id} id={id} />
      ))}
    </>
  );
}
