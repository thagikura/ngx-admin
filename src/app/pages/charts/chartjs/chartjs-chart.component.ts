import { Component, ElementRef, AfterViewInit, Input } from '@angular/core';
import Chart from 'chart.js';

@Component({
  selector: 'ngx-chart',
  template: '<canvas></canvas>',
})
export class ChartjsChartComponent implements AfterViewInit {
  @Input() type: string;
  @Input() data: any;
  @Input() options: any;

  private chart: any;

  constructor(private el: ElementRef) {}

  ngAfterViewInit(): void {
    const canvas: HTMLCanvasElement = this.el.nativeElement.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    this.chart = new Chart(ctx, {
      type: this.type,
      data: this.data,
      options: this.options,
    });
  }
}
