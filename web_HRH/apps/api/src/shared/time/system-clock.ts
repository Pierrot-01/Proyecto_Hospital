import { Injectable } from '@nestjs/common';
import type { Reloj } from '../../modules/identity/application/ports/reloj.port';

@Injectable()
export class RelojSistema implements Reloj {
  ahora(): Date {
    return new Date();
  }
}
