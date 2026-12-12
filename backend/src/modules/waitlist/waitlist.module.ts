import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WaitlistController } from './waitlist.controller';
import { WaitlistService } from './waitlist.service';

@Global()
@Module({
  imports: [AuthModule],
  controllers: [WaitlistController],
  providers: [WaitlistService],
  exports: [WaitlistService],
})
export class WaitlistModule {}
