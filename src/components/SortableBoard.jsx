import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { WIDGET_REGISTRY } from '../config/widgetRegistry';
import SortableItem from './SortableItem';

export default function SortableBoard({ items, setItems, onRemoveItem, isEditMode }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const resize = (id, size) => {
    setItems(current => current.map(item => item.i === id ? { ...item, ...size } : item));
  };

  const reorder = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    setItems(current => arrayMove(current, current.findIndex(item => item.i === active.id), current.findIndex(item => item.i === over.id)));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={reorder}>
      <SortableContext items={items.map(item => item.i)} strategy={rectSortingStrategy}>
        <div className={'bento-grid' + (isEditMode ? ' is-editing' : '')} data-module="SortableBoard">
          {items.map(item => {
            const config = WIDGET_REGISTRY[item.type];
            return config && (
              <SortableItem key={item.i} widget={item} config={config} isEditMode={isEditMode} onRemove={onRemoveItem} onResize={resize} />
            );
          })}
        </div>
      </SortableContext>
    </DndContext>
  );
}
