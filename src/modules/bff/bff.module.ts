import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ContentModule } from '../content/content.module.js';
import { EhrGatewayModule } from '../ehr-gateway/ehr-gateway.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { AppPageController } from './app-page.controller.js';
import { InChartController } from './in-chart.controller.js';
import { RemoteControlController } from './remote-control.controller.js';
import { ScreenPageController } from './screen-page.controller.js';

/** BFF: the In-chart app's only backend. Session (auth) + gateway (chart data) + sessions (remote control). */
@Module({
  imports: [AuthModule, EhrGatewayModule, SessionsModule, ContentModule],
  controllers: [InChartController, RemoteControlController, AppPageController, ScreenPageController],
})
export class BffModule {}
