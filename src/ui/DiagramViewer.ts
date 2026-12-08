/**
 * Интерактивный просмотр SVG-диаграммы: масштабирование (кнопки и колесо мыши),
 * панорамирование перетаскиванием, вписывание в область и выбор класса кликом.
 *
 * SVG вставляется только тот, который сгенерирован DiagramGenerator
 * (все пользовательские строки в нём экранированы).
 */
export class DiagramViewer {
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private contentWidth = 0;
  private contentHeight = 0;
  private panPointerId: number | null = null;
  private pointerDownTarget: Element | null = null;
  private panCaptured = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private movedDistance = 0;

  /** Обработчик клика по классу на диаграмме (устанавливается контроллером через DomUi). */
  public onClassClick: ((classId: number) => void) | null = null;

  private static readonly MIN_SCALE = 0.15;
  private static readonly MAX_SCALE = 4;
  private static readonly CLICK_THRESHOLD = 4;

  constructor(
    private readonly viewport: HTMLElement,
    private readonly canvas: HTMLElement
  ) {
    this.viewport.addEventListener('wheel', (event: WheelEvent) => this.handleWheel(event), { passive: false });
    this.viewport.addEventListener('pointerdown', (event: PointerEvent) => this.handlePointerDown(event));
    this.viewport.addEventListener('pointermove', (event: PointerEvent) => this.handlePointerMove(event));
    this.viewport.addEventListener('pointerup', (event: PointerEvent) => this.handlePointerUp(event));
    this.viewport.addEventListener('pointercancel', () => {
      this.panPointerId = null;
      this.panCaptured = false;
    });
  }

  public render(svgMarkup: string): void {
    this.canvas.innerHTML = svgMarkup;
    const svgElement = this.canvas.querySelector('svg');
    const viewBox = svgElement?.getAttribute('viewBox') ?? '';
    const parts = viewBox.split(/\s+/).map((value) => Number(value));
    this.contentWidth = parts.length === 4 && Number.isFinite(parts[2]) ? (parts[2] as number) : 0;
    this.contentHeight = parts.length === 4 && Number.isFinite(parts[3]) ? (parts[3] as number) : 0;
    this.fitToViewport();
  }

  public clear(): void {
    this.canvas.innerHTML = '';
    this.contentWidth = 0;
    this.contentHeight = 0;
  }

  public hasDiagram(): boolean {
    return this.contentWidth > 0 && this.contentHeight > 0;
  }

  public fitToViewport(): void {
    if (!this.hasDiagram()) {
      return;
    }
    const rect = this.viewport.getBoundingClientRect();
    const availableWidth = Math.max(rect.width - 48, 100);
    const availableHeight = Math.max(rect.height - 48, 100);
    const fitScale = Math.min(availableWidth / this.contentWidth, availableHeight / this.contentHeight, 1);
    this.scale = Math.max(fitScale, DiagramViewer.MIN_SCALE);
    this.offsetX = (rect.width - this.contentWidth * this.scale) / 2;
    this.offsetY = (rect.height - this.contentHeight * this.scale) / 2;
    this.applyTransform();
  }

  public zoomIn(): void {
    const rect = this.viewport.getBoundingClientRect();
    this.zoomBy(1.25, rect.width / 2, rect.height / 2);
  }

  public zoomOut(): void {
    const rect = this.viewport.getBoundingClientRect();
    this.zoomBy(1 / 1.25, rect.width / 2, rect.height / 2);
  }

  private zoomBy(factor: number, centerX: number, centerY: number): void {
    const nextScale = Math.min(
      DiagramViewer.MAX_SCALE,
      Math.max(DiagramViewer.MIN_SCALE, this.scale * factor)
    );
    if (nextScale === this.scale) {
      return;
    }
    const ratio = nextScale / this.scale;
    this.offsetX = centerX - (centerX - this.offsetX) * ratio;
    this.offsetY = centerY - (centerY - this.offsetY) * ratio;
    this.scale = nextScale;
    this.applyTransform();
  }

  private handleWheel(event: WheelEvent): void {
    if (!this.hasDiagram()) {
      return;
    }
    event.preventDefault();
    const rect = this.viewport.getBoundingClientRect();
    const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
    this.zoomBy(factor, event.clientX - rect.left, event.clientY - rect.top);
  }

  private handlePointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    // Клики по элементам управления панели сведений не должны включать панорамирование.
    const target = event.target as Element | null;
    if (target?.closest('.class-details') !== null || target?.closest('button') !== null) {
      return;
    }
    this.panPointerId = event.pointerId;
    this.pointerDownTarget = target;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.movedDistance = 0;
    this.panCaptured = false;
  }

  private handlePointerMove(event: PointerEvent): void {
    if (this.panPointerId !== event.pointerId) {
      return;
    }
    const deltaX = event.clientX - this.lastPointerX;
    const deltaY = event.clientY - this.lastPointerY;
    this.movedDistance += Math.abs(deltaX) + Math.abs(deltaY);
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    if (this.movedDistance > DiagramViewer.CLICK_THRESHOLD) {
      // Перехват включается только при начале панорамирования: ранний setPointerCapture
      // перенаправлял бы события click на viewport и ломал бы клики по кнопкам.
      if (!this.panCaptured) {
        try {
          this.viewport.setPointerCapture(event.pointerId);
        } catch {
          // Перехват указателя не критичен для панорамирования.
        }
        this.panCaptured = true;
      }
      this.offsetX += deltaX;
      this.offsetY += deltaY;
      this.applyTransform();
    }
  }

  private handlePointerUp(event: PointerEvent): void {
    if (this.panPointerId !== event.pointerId) {
      return;
    }
    this.panPointerId = null;
    if (this.movedDistance <= DiagramViewer.CLICK_THRESHOLD) {
      // setPointerCapture перенаправляет target на viewport, поэтому используем
      // цель, зафиксированную в момент нажатия (pointerdown).
      const group = this.pointerDownTarget?.closest('.uml-class') ?? null;
      if (group !== null) {
        const id = Number(group.getAttribute('data-class-id'));
        if (!Number.isNaN(id) && this.onClassClick !== null) {
          this.onClassClick(id);
        }
      }
    }
    this.pointerDownTarget = null;
  }

  /** Визуальное выделение выбранного класса на диаграмме. */
  public selectClass(classId: number | null): void {
    this.canvas.querySelectorAll('.uml-class.selected').forEach((group) => group.classList.remove('selected'));
    if (classId !== null) {
      const target = this.canvas.querySelector(`.uml-class[data-class-id="${classId}"]`);
      target?.classList.add('selected');
    }
  }

  private applyTransform(): void {
    this.canvas.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px) scale(${this.scale})`;
  }
}
