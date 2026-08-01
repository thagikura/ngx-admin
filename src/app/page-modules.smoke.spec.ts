import { TestBed, waitForAsync } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

import { CoreModule } from './@core/core.module';
import { ThemeModule } from './@theme/theme.module';
import { DashboardModule } from './pages/dashboard/dashboard.module';
import { ECommerceModule } from './pages/e-commerce/e-commerce.module';
import { LayoutModule } from './pages/layout/layout.module';
import { FormsModule as PagesFormsModule } from './pages/forms/forms.module';
import { UiFeaturesModule } from './pages/ui-features/ui-features.module';
import { ModalOverlaysModule } from './pages/modal-overlays/modal-overlays.module';
import { ExtraComponentsModule } from './pages/extra-components/extra-components.module';
import { MapsModule } from './pages/maps/maps.module';
import { ChartsModule } from './pages/charts/charts.module';
import { EditorsModule } from './pages/editors/editors.module';
import { TablesModule } from './pages/tables/tables.module';
import { MiscellaneousModule } from './pages/miscellaneous/miscellaneous.module';

const PAGE_MODULES: [string, any][] = [
  ['DashboardModule', DashboardModule],
  ['ECommerceModule', ECommerceModule],
  ['LayoutModule', LayoutModule],
  ['FormsModule', PagesFormsModule],
  ['UiFeaturesModule', UiFeaturesModule],
  ['ModalOverlaysModule', ModalOverlaysModule],
  ['ExtraComponentsModule', ExtraComponentsModule],
  ['MapsModule', MapsModule],
  ['ChartsModule', ChartsModule],
  ['EditorsModule', EditorsModule],
  ['TablesModule', TablesModule],
  ['MiscellaneousModule', MiscellaneousModule],
];

PAGE_MODULES.forEach(([name, moduleRef]) => {
  describe(`${name} smoke test`, () => {
    beforeEach(waitForAsync(() => {
      TestBed
        .configureTestingModule({
          imports: [
            NoopAnimationsModule,
            RouterTestingModule,
            CoreModule.forRoot(),
            ThemeModule.forRoot(),
            moduleRef,
          ],
        })
        .compileComponents();
    }));

    it('should compile in the testbed', () => {
      expect(true).toBe(true);
    });
  });
});
