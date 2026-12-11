import { useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import GameLayout from "@/features/new-games/components/GameLayout";

const EVENTS = [
  { id: 1, text: "Criação do mundo", order: 1 },
  { id: 2, text: "Adão e Eva no Éden", order: 2 },
  { id: 3, text: "O dilúvio de Noé", order: 3 },
  { id: 4, text: "Torre de Babel", order: 4 },
  { id: 5, text: "Abraão sai de Ur", order: 5 },
  { id: 6, text: "Êxodo do Egito", order: 6 },
  { id: 7, text: "Davi se torna rei", order: 7 },
  { id: 8, text: "Nascimento de Jesus", order: 8 },
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ChronologicalOrderGame = () => {
  const [items, setItems] = useState(() => shuffle(EVENTS));
  const [checked, setChecked] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const dragIdxRef = useRef<number | null>(null);
  const itemsRef = useRef(items);

  const isCorrect = items.every((item, i) => i === 0 || items[i - 1].order <= item.order);

  const moveItem = (from: number, to: number) => {
    const newItems = [...itemsRef.current];
    if (from < 0 || to < 0 || from >= newItems.length || to >= newItems.length || from === to) return;
    const [moved] = newItems.splice(from, 1);
    newItems.splice(to, 0, moved);
    itemsRef.current = newItems;
    setItems(newItems);
    setChecked(false);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>, index: number) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragIdxRef.current = index;
    setDragIdx(index);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const from = dragIdxRef.current;
    if (from === null) return;

    const target = event.currentTarget.ownerDocument
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-sort-index]");
    const to = Number(target?.dataset.sortIndex);
    if (target && Number.isInteger(to) && from !== to) {
      moveItem(from, to);
      dragIdxRef.current = to;
      setDragIdx(to);
    }
  };

  const finishPointerDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragIdxRef.current = null;
    setDragIdx(null);
  };

  const restart = () => {
    const shuffled = shuffle(EVENTS);
    itemsRef.current = shuffled;
    setItems(shuffled);
    setChecked(false);
  };

  return (
    <GameLayout title="Ordem Cronológica" emoji="⏳">
      <p className="text-sm text-muted-foreground text-center mb-4">Arraste pela alça para ordenar os eventos bíblicos ou use as setas.</p>

      <div className="space-y-2 mb-4">
        {items.map((item, i) => (
          <div
            key={item.id}
            data-sort-index={i}
            className={`flex items-center gap-3 rounded-lg border-2 bg-card p-3 transition-all ${
              checked ? (item.order === i + 1 ? "border-game-success" : "border-game-error") : "border-border"
            } ${dragIdx === i ? "opacity-60" : ""}`}
          >
            <button
              type="button"
              aria-label={`Arrastar ${item.text} para outra posição`}
              className="touch-none cursor-grab rounded p-1 text-muted-foreground hover:text-foreground active:cursor-grabbing"
              onPointerDown={(event) => handlePointerDown(event, i)}
              onPointerMove={handlePointerMove}
              onPointerUp={finishPointerDrag}
              onPointerCancel={finishPointerDrag}
              onLostPointerCapture={() => {
                dragIdxRef.current = null;
                setDragIdx(null);
              }}
            >
              <GripVertical className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center text-sm font-bold">{i + 1}</span>
            <span className="min-w-0 flex-1 font-body font-semibold">{item.text}</span>
            <div className="ml-auto flex flex-col gap-0.5">
              {i > 0 && <button type="button" aria-label={`Mover ${item.text} para cima`} onClick={() => moveItem(i, i - 1)} className="text-xs text-muted-foreground hover:text-foreground">▲</button>}
              {i < items.length - 1 && <button type="button" aria-label={`Mover ${item.text} para baixo`} onClick={() => moveItem(i, i + 1)} className="text-xs text-muted-foreground hover:text-foreground">▼</button>}
            </div>
          </div>
        ))}
      </div>

      {checked && isCorrect ? (
        <div className="text-center animate-bounce-in">
          <p className="text-xl font-display font-bold text-game-success">🎉 Ordem perfeita!</p>
          <button onClick={restart} className="btn-game mt-3">Jogar Novamente</button>
        </div>
      ) : (
        <button onClick={() => setChecked(true)} className="btn-game w-full">
          {checked ? "Tente novamente - Verifique" : "Verificar Ordem"}
        </button>
      )}
    </GameLayout>
  );
};

export default ChronologicalOrderGame;
