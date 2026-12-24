import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  /**
   * Reports that the API is responding without querying external dependencies.
   */
  @Get()
  health() {
    return { ok: true };
  }
}
