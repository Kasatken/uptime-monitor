import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { MonitorStatus, RegionalStatusDto } from '@vigil/shared';
import type { CheckRecord, IncidentRecord, MonitorRecord } from '../database/schema.js';

export const DomainEvent = {
  MonitorSaved: 'monitor.saved',
  MonitorRemoved: 'monitor.removed',
  CheckCompleted: 'check.completed',
  MonitorStatusChanged: 'monitor.status-changed',
  IncidentOpened: 'incident.opened',
  IncidentResolved: 'incident.resolved',
  RegionChecked: 'region.checked',
  RegionChanged: 'region.changed',
  SilencesChanged: 'silences.changed',
  ProbesChanged: 'probes.changed',
} as const;

export interface MonitorSavedEvent {
  monitor: MonitorRecord;
}

export interface MonitorRemovedEvent {
  id: string;
}

export interface CheckCompletedEvent {
  monitor: MonitorRecord;
  check: CheckRecord;
}

export interface MonitorStatusChangedEvent {
  monitor: MonitorRecord;
  previousStatus: MonitorStatus;
  cause: string | null;
}

export interface IncidentEvent {
  incident: IncidentRecord;
  monitor: MonitorRecord;
}

export interface RegionEvent {
  monitor: MonitorRecord;
  region: RegionalStatusDto;
}

interface DomainEventPayloads {
  [DomainEvent.MonitorSaved]: MonitorSavedEvent;
  [DomainEvent.MonitorRemoved]: MonitorRemovedEvent;
  [DomainEvent.CheckCompleted]: CheckCompletedEvent;
  [DomainEvent.MonitorStatusChanged]: MonitorStatusChangedEvent;
  [DomainEvent.IncidentOpened]: IncidentEvent;
  [DomainEvent.IncidentResolved]: IncidentEvent;
  /** every probe result */
  [DomainEvent.RegionChecked]: RegionEvent;
  /** a region became confirmed down, or came back */
  [DomainEvent.RegionChanged]: RegionEvent;
  [DomainEvent.SilencesChanged]: null;
  [DomainEvent.ProbesChanged]: null;
}

@Injectable()
export class DomainEvents {
  constructor(private readonly emitter: EventEmitter2) {}

  emit<K extends keyof DomainEventPayloads>(event: K, payload: DomainEventPayloads[K]): void {
    this.emitter.emit(event, payload);
  }
}
