/**
 * Экспорт SVG-диаграммы в файл: Blob + временная ссылка для скачивания.
 * Вынесен в отдельный класс (единственная ответственность) и за интерфейс,
 * чтобы контроллер можно было тестировать без браузерного API.
 */
export interface SvgDownloadSink {
  export(svgMarkup: string, fileName: string): void;
}

export class SvgExporter implements SvgDownloadSink {
  public export(svgMarkup: string, fileName: string): void {
    const declaration = '<?xml version="1.0" encoding="UTF-8"?>\n';
    const blob = new Blob([declaration + svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
