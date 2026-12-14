import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { z } from 'zod';
import { DatabaseModule } from '../database/database.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

@Module({
  imports: [
    DatabaseModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: z.string().trim().min(32).parse(process.env.JWT_SECRET),
        signOptions: { expiresIn: 3600, algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [JwtModule],
})
export class AuthModule {}
