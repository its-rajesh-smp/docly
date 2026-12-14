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

  intercept(context: ExecutionContext, next: CallHandler) {
    const start = performance.now();
    const handler = context.getClass().name + '.' + context.getHandler().name;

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
