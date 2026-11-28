import { Controller, Get, Inject, Query } from '@nestjs/common';
import { AvailabilityQuerySchema, type AvailabilityResponse } from '@hhrh/contracts';
import { Public } from '../../../identity/presentation/decorators/public.decorator';
import { ConsultarDisponibilidadUseCase } from '../../application/use-cases/consultar-disponibilidad.usecase';
import { fechaIsoHospitalDe } from '../../domain/services/hospital-time';

@Controller('availability')
export class AvailabilityController {
  constructor(
    @Inject(ConsultarDisponibilidadUseCase)
    private readonly consultarDisponibilidad: ConsultarDisponibilidadUseCase,
  ) {}

  @Get()
  @Public()
  async getAvailability(
    @Query('specialtyId') specialtyId?: string,
    @Query('doctorId') doctorId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ): Promise<AvailabilityResponse> {
    const ahora = new Date();
    const today = fechaIsoHospitalDe(ahora);
    const futureDate = fechaIsoHospitalDe(new Date(ahora.getTime() + 14 * 24 * 3600 * 1000));

    const validated = AvailabilityQuerySchema.parse({
      specialtyId: specialtyId || undefined,
      doctorId: doctorId || undefined,
      dateFrom: dateFrom || today,
      dateTo: dateTo || futureDate,
    });

    const resultado = await this.consultarDisponibilidad.execute(validated);

    return {
      slots: resultado.slots,
      total: resultado.total,
    };
  }
}
