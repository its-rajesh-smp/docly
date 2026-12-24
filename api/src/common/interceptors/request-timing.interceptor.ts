import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { finalize } from 'rxjs';

@Injectable()
export class RequestTimingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  /**
   * Logs the handler name and elapsed time when the request stream ends.
   * @param context Execution context for the current HTTP request.
   * @param next Handler that continues the request pipeline.
   */
  intercept(context: ExecutionContext, next: CallHandler) {
    const start = performance.now();
    const handler = context.getClass().name + '.' + context.getHandler().name;

    if (handler === 'AuthController.health') return next.handle();

    return next
      .handle()
      .pipe(
        finalize(() =>
          this.logger.log(
            handler + ' took ' + Math.round(performance.now() - start) + ' ms',
          ),
        ),
      );
  }
}
