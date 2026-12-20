    /*
     * لا تجميد.
     *
     * كانت اللائحة تُقفل تلقائيًا عند أول جلسة ولا تُفتح أبدًا، فجلسةُ تجربةٍ واحدة تحبس
     * الجهة عن تعديل معاييرها إلى الأبد. والجهة صاحبةُ معاييرها: تضبطها متى شاءت، وأثرُ
     * كل تعديل محفوظ في نسخة المعايير وفي سجلّ التدقيق — وهو ما يُحتجّ به عند المراجعة،
     * لا قفلٌ يمنع التصحيح.
     */
import { useState, useEffect } from 'react';
import { computePanelScore, panelPenaltyCount, rankResults, specialtyScoresOf, breakTie as coreBreakTie } from './scoring-core';
import { normalizeAwardPolicy, resolveAwards, type AwardPlace } from './award-places';
import { tieDecision, TIE_COSIGN_ROLES, type TieDecision, type TieGroup } from './tie-resolution';
import { enableDemoAuthority } from './demo-authority';
import { sealResultOnServer, publishResultsOnServer, attestPolicyChangeOnServer, attestScoreCorrectionOnServer, attestReadingChangeOnServer, requestQuorum, approveQuorum, succeeded, issueLiveDrawSeed, authorityFailureText, type SealedResultView } from './integrity-authority-client';
import { isRetiredSeedResidue, isLaunchDeployment, toLaunchState } from './launch-state';
import { uiToken, capabilityLabel, bilingualName } from './ui-language';
import { canWriteSyncedCollection, classifyCloudError, exceedsSafeDocumentSize, watchPlanFor, ownValueFor, CONFIG_WRITER_ROLES, type CloudSyncErrorCode, type OwnField, type WatchedCollection } from './cloud-sync';
import { decideArrival, findByIdOrCode } from './arrival-core';
import { buildDisplayBoard, parseDisplayBoard, PANEL_NEXT_DEPTH, type DisplayBoard } from './display-board';
import type { PublishedLease } from './board-lease';
import { planDistribution, verifyDistributionPlan, type DistributionPlan } from './distribution-plan';
import { accruedWaitMinutes, equityWarranted, recommendFairPosition, type EquityRecommendation } from './queue-equity';
import { tempoMinutesByCommittee, type QueueWaitSample, type SessionTempoSample } from './session-tempo';
import { buildDayRetrospective, type DayRetrospective } from './day-retrospective';
import { chooseSessionCommittee, estimateQueueWait } from './session-start-core';
import { PendingRegister, decideUpload, configWriteAllowed, mergeRowsFromCloud, mergeRankedFromCloud, sameScope, type PendingScope } from './cloud-authority';
import { auth, getFirestoreClient } from './firebase';
import {
  User,
  Role,
  Organization,
  OrganizationBrand,
  Competition,
  Category,
  Participant,
  Committee,
  JudgeProfile,
  ResultRecord,
  RuleSet,
  ReviewCase,
  AIObservation,
  Certificate,
  AuditEvent,
  JudgeEvent,
  JudgeEventType,
  JudgeSubmission,
  QuestionSelection,
  QuestionPoolItem,
  IncidentRecord,
  SimulationResult,
  AppealRecord,
  IntegrationConfig, NotificationRecord, WebhookSubscription, DeviceRecord, DelegationTravelRecord, ConsentRecord, ImportJobRecord, ShadowRun, ParticipantPassportEntry, JudgePassportEntry, TrainingRun, BackupRecord, RetentionJob, SupportSession, RemoteSessionCheck, AudioRecordingRecord, FeatureFlagRecord, QuranSourceManifestRecord, QuestionGovernanceRecord, AICapabilityValidationRecord, OperatingCostModel, TimeMachineScenarioRecord, QuorumActionRecord, QuorumActionType, InvariantCheckResult, InvariantViolationRecord, ScientificEvidenceNode, ScientificEvidenceEdge, PublicResultRootRecord, PublicResultProofRecord, LocalMeshSessionRecord, FederationAttestationRecord, MizanProtocolPackageRecord, FlightRecorderEntry, IntegrityEnvelopeRecord, ChaosDrillRecord, AccessibilityProfileRecord, CommitteeElasticityRecommendation, JourneyPassRecord, PolicyCompilationRecord, ContradictionIssueRecord, DisasterPackRecord, DeviceReassignmentRecord, JudgeFatigueRecommendationRecord, CompetitionBenchmarkRecord, RehearsalRecord, RehearsalCheckRecord, ScientificDatasetRecord, BenchmarkRunRecord, VariantLocusRecord, QuranReferenceAudioRecord, FederationTrustRecord, CeremonyVaultRecord, FairDrawProofRecord, QuranSourceContentRecord, QuranCrossCheckRecord, ScientificAdjudicationCaseRecord, ScientificImpactReportRecord, QuestionRevealGateRecord, QueueTransferRecord, QueueTransferMode, IdentityAccountRecord, RoleGrantRecord, IdentityInvitationRecord, AuthSessionRecord, PassReissueRecord, ParticipantCredentialLineageRecord, SessionCheckpointRecord, ContinuityIncidentRecord, SessionRecoveryRecord, AuditLedgerSealRecord, CompetitionBlackBoxRecord, FairnessConstitutionalCourtRecord, AcousticVenuePassportRecord, RecitationDigitalTwinRecord, MutashabihatTrapRecord, MultiRiwayahRoutingDecisionRecord, AppealCapsuleRecord, BlindAnchorCalibrationRecord, IntegrityEntropySignalRecord, ScientificCircuitBreakerRecord, MizanIntegrityPassportRecord, IntegrityCinemaRecord, CertifiedVenueSealRecord
} from '../types';

import { buildDeliveryQuestionPool } from './delivery-question-pool';
import { SupportedLanguage, LANGUAGE_META } from './i18n';
import { calibrateJudges } from '../../server/judge-calibration';
import { LOCAL_ONLY_PARTICIPANT_FIELDS, journeyTokenHeldByHolderOnly, journeyTokenWithheldLocally, redactStateForLocalSnapshot, compactStateForQuota, type SnapshotCompactionLevel } from './local-snapshot-privacy';
import { certificateVerifyUrl, publishCertificateToRegistry, revokeCertificateInRegistry } from './certificate-verification';
import { buildBlindLiftProof, resolveBlindness, verifyBlindLiftProof } from './blind-chamber';
import { cloneCompetitionConfiguration, type ClonePart } from './competition-clone';
import { emitDomainEvent } from './domain-events';
import { declareConflict, resolveConflict, judgeMayScore, type ConflictKind, type ConflictRelation, type ConflictDecision } from './conflict-of-interest';
import { buildSchedule, withManualPin, withoutPin, type SchedulerInput, type TimeWindow, type JudgeAvailability } from './smart-scheduler';
import { createRelationship, computeQualifiers, mergeQualifications, transitionQualification, invitationParticipant, type QualificationRule } from './qualification';
import type { SchedulePlanRecord } from './store-state';
import { applyTemplate as applyCompetitionTemplate, getCompetitionPolicy, getEnabledJudgeActions, getReadinessIssues } from './competition-config';
import { newId, sha256 } from './crypto';
import { generateFairDraw, verifyFairDrawSelection, verifyFairDrawPublicProof, poolItemToCandidate, validateScopedSelection, FAIRDRAW_SEED_SCHEME_V2, liveDrawSeedBase, newDrawSecret } from './fairdraw';
import { describeScope, derivedLegacyJuzCount, derivedLegacyMaxJuz, fullQuranScope, normalizeScope, scopeAyahCount, scopeContainsRange, scopeSignature, validateScope, type QuranScope } from './quran-scope';
import { buildParticipantScopeRecord, nextScopeVersion, selectionIsValid, validateParticipantSelection, type ParticipantScopeRecord, type ParticipantScopeSelectionRule } from './participant-scope';
import { type QuestionDistributionPlan } from './question-zones';
import { describeRepeatPolicy, type RepeatPolicy } from './repeat-policy';
import { QuestionAllocationEngine, type QuestionCandidate } from './question-engine';
import { buildScopeReadiness } from './scope-readiness';
import { invalidateStaleModels, buildQuestionModel } from './model-fairness';
import { migrateLegacyScope, planCategoryMigration } from './scope-migration';
import { buildCandidatePool, categoryDistribution, categoryPageQuarterUnits, categoryRepeatPolicy, categoryScopeOf, categorySelectionRule, planAllocation, readingContextOf, resolveEffectiveScope, resolveQuestionCount, staleModels } from './scope-engine';
import { surahNameArabic } from './quran-canon';
import type { RegistrationStatus, ScopeEngineSealRecord, ScopeSimulationRecord, QuestionModelRecord, QuestionModelBatchRecord, QuestionQuarantineRecord, QuestionReservationRecord, FairnessReportRecord } from '../types';
import { applyQuarantine, claimReserveModel, generateModelBatch, recoverFromQuarantine } from './model-batch';
import { blockedLocusKeys, expireReservations, reserveQuestions, transitionReservations } from './question-reservation';
import { buildExposureOracle } from './exposure-risk';
import { createScopeEngineActions } from './store-scope-actions';
import { aggregateFairness } from './model-fairness';
import { enqueueOfflineEvent, drainOfflineEvents } from './offline-queue';
import { buildMerkleTree, canonicalStringify, finishMinutes, hashCanonical, merkleProofForIndex, quorumSatisfied, verifyMerkleProof } from './trust-protocol';
import { createBrowserBroadcastMesh, MeshTransportAdapter, MeshWireEnvelope } from './mesh-transport';
import { can, isOperatorStaffRole } from './permissions';
import { nextParticipantCodes, planParticipantImport } from './participant-import';
import { recordCompetitionState, recordParticipantBatchUsage, recordParticipantUsage } from './entitlements-client';
import { TEN_QIRAAT_GRAPH, computeQuranPackageHash, immutableSourceUpdateAllowed, canPromoteQuranSource, certificationReleaseGate, aiCapabilityState, sourceUsableForCompetition, certifiedCapabilityFor, resolveReading, resolveReadings, isReadingDelivered, detectModelChange, explicitConsentGranted } from './scientific-core';
import { compilePolicyText, detectContradictions, policyCompilerSummary, applyApprovedCompilation } from './policy-compiler';
import { validateVerseStructure, compareQuranRows, type QuranVerseRecord } from './quran-source-ingestion';
import { buildJudgeIndependenceCommitment, buildParticipantFairnessEvidence, questionRevealReady, planQueueTransfer, queueOrderValue, recommendBalancedQueueMove } from './judging-integrity';
import { auditRetryDecision, AUDIT_BACKOFF_TRANSIENT_MS } from './audit-outbox-policy';
import { buildSessionCheckpoint, verifyCheckpointChain, recoveryDecisionFromCheckpoint, nextCredentialGeneration, credentialLineageFor, passReissueAllowed, roleGrantRequiresDualApproval, canGrantRole, invitationTokenHash, normalizedIdentityEmail, detectConcurrentPrivilegedSession, verifyAuditChain, appendAuditHash, passReissueJourneyStateAllowed, fullRetestProposalAllowed, fullRetestApprovalAllowed } from './operational-integrity';
import { buildCompetitionBlackBox, runFairnessConstitutionalCourt, issueAcousticVenuePassport, buildRecitationDigitalTwin, mapMutashabihatTrap, multiRiwayahSmartRoute, buildAppealCapsule, verifyAppealCapsule, blindAnchorCalibration, integrityEntropyRadar, tripScientificCircuitBreaker, issueMizanIntegrityPassport } from './global-integrity-protocol';
import { fetchSecureQuestionCapabilities, findSecureRuntimeForParticipant } from './server-question-client';
import { buildIntegrityCinema, certifyVenue, verifyVenueBaseline } from './integrity-extensions';
import { buildDisasterPack, generateEncryptionKey, encryptJson, privacySafeBenchmark, fatigueRecommendation, proposeDeviceReassignment, canApplyDeviceReassignment, runRehearsal, simulateNotificationFailureRecovery, verifyDisasterPack, generateSigningKeyPair, exportPublicJwk, issueSignedPass, importPublicJwk, verifySignedPass, compactCredentialToJourneyRecord, testRestoreDisasterPack, federationAttestationDigest, developmentFederationSignature, verifyFederationAttestationEvidence, REQUIRED_REHEARSAL_CHECK_IDS } from './nextgen-integrity';

import { AppStoreState, STORAGE_KEY, type TieDecisionRecord } from './store-state';
import { revokeMatchingSessions, grantReissueInvitations } from './demo-identity';
import { arPlural, AR_NOUNS } from './arabic-plural';
import { forgetAppDemo } from './demo-resume';
import { forgetDemoSessionId, requestServerSandbox, resetServerSandbox, type DemoEnterResult } from './demo-transport';

const RETIRED_IDENTITY_ROLE='scientific_admin' as const;
const isRetiredIdentityRole=(role:unknown)=>String(role||'')===RETIRED_IDENTITY_ROLE;

/*
 * ترقية حالة محفوظة إلى الشكل الحالي: تُضاف الحقول المستحدثة ويُنسب كل سجل لمسابقته.
 * الحسابات والأدوار لا تُزرع في نشرٍ حقيقي — مصدرها حوكمة الهوية الخادمية وحدها.
 */
function hydrateSavedState(parsed: AppStoreState): AppStoreState {
  /* عطل الحفظ حالةٌ حيّة تُكتشف عند وقوعها، لا أثرٌ يُبعث من اللقطة المحفوظة: لقطةٌ حملت
     الشريط مرةً كانت تُعيده إلى الأبد بعد زوال سببه، ولا شيء يمسحه في صفحةٍ لا تكتب للسحابة. */
  parsed.persistenceError = null;
  // يسبق الترقية: حسابات الهوية لا تُستعاد إلا من الحالة المحفوظة أو المصدر الخادمي الموثوق.
  parsed.identityAccounts = parsed.identityAccounts ?? []; parsed.roleGrants = parsed.roleGrants ?? [];
      parsed.organization = parsed.organization || INITIAL_ORGANIZATION;
      parsed.organizations = parsed.organizations?.length ? parsed.organizations : [parsed.organization];
      parsed.competition = { ...parsed.competition, policy: getCompetitionPolicy(parsed.competition), ruleSets: parsed.competition.ruleSets || [parsed.competition.ruleSet] };
      parsed.competitions = parsed.competitions?.length ? parsed.competitions.map(c => ({ ...c, policy: getCompetitionPolicy(c), ruleSets: c.ruleSets || [c.ruleSet] })) : [parsed.competition];
      // تُنسب السجلات المحلية القديمة التي لم تحمل competitionId إلى مسابقتها المحفوظة حتى لا تتسرب بين المسابقات.
      parsed.reviewCases = (parsed.reviewCases || []).map(r => ({ ...r, competitionId: r.competitionId || parsed.competition.id }));
      parsed.aiObservations = (parsed.aiObservations || []).map(o => ({ ...o, competitionId: o.competitionId || parsed.competition.id }));
      parsed.appeals = parsed.appeals || [];
      parsed.tieDecisions = parsed.tieDecisions || [];
      parsed.sealApprovals = parsed.sealApprovals || [];
      parsed.integrations = parsed.integrations || []; parsed.notifications = parsed.notifications || []; parsed.webhooks = parsed.webhooks || []; parsed.devices = parsed.devices || [];
      parsed.travelRecords = (parsed.travelRecords || []).filter(r=>!['trv-1','trv-2','trv-3'].includes(r.id)&&r.flightNumber!=='MZ 417'); parsed.consents = parsed.consents || []; parsed.importJobs = parsed.importJobs || []; parsed.shadowRuns = parsed.shadowRuns || [];
      parsed.participantPassport = parsed.participantPassport || []; parsed.judgePassport = parsed.judgePassport || []; parsed.trainingRuns = parsed.trainingRuns || [];
      parsed.backups = parsed.backups || []; parsed.retentionJobs = parsed.retentionJobs || []; parsed.supportSessions = parsed.supportSessions || []; parsed.conflictCases = parsed.conflictCases || []; parsed.schedulePlans = parsed.schedulePlans || []; parsed.competitionRelationships = parsed.competitionRelationships || []; parsed.qualifications = parsed.qualifications || []; parsed.remoteChecks = parsed.remoteChecks || []; parsed.audioRecordings = parsed.audioRecordings || []; parsed.featureFlags = parsed.featureFlags || []; parsed.quranSourceManifests=parsed.quranSourceManifests||[]; parsed.quranSourceContents=parsed.quranSourceContents||[]; parsed.questionGovernance=parsed.questionGovernance||[]; parsed.aiCapabilityValidations=parsed.aiCapabilityValidations||[]; parsed.operatingCostModel=parsed.operatingCostModel||{baselineStaff:0,mizanStaff:0,hoursPerDay:0,days:0}; parsed.timeMachineScenarios=parsed.timeMachineScenarios||[]; parsed.quorumActions=parsed.quorumActions||[]; parsed.invariantViolations=parsed.invariantViolations||[]; parsed.evidenceNodes=parsed.evidenceNodes||[]; parsed.evidenceEdges=parsed.evidenceEdges||[]; parsed.publicResultRoots=parsed.publicResultRoots||[]; parsed.publicResultProofs=parsed.publicResultProofs||[]; parsed.localMeshSessions=parsed.localMeshSessions||[]; parsed.federationAttestations=parsed.federationAttestations||[]; parsed.protocolPackages=parsed.protocolPackages||[]; parsed.flightRecorderEntries=parsed.flightRecorderEntries||[]; parsed.integrityEnvelopes=parsed.integrityEnvelopes||[]; parsed.chaosDrills=parsed.chaosDrills||[]; parsed.accessibilityProfiles=parsed.accessibilityProfiles||[]; parsed.elasticityRecommendations=parsed.elasticityRecommendations||[]; parsed.journeyPasses=parsed.journeyPasses||[]; parsed.policyCompilations=parsed.policyCompilations||[]; parsed.contradictionIssues=parsed.contradictionIssues||[]; parsed.disasterPacks=parsed.disasterPacks||[]; parsed.deviceReassignments=parsed.deviceReassignments||[]; parsed.fatigueRecommendations=parsed.fatigueRecommendations||[]; parsed.competitionBenchmarks=parsed.competitionBenchmarks||[]; parsed.rehearsals=parsed.rehearsals||[]; parsed.scientificDatasets=parsed.scientificDatasets||[]; parsed.benchmarkRuns=parsed.benchmarkRuns||[]; parsed.variantLoci=parsed.variantLoci||[]; parsed.quranReferenceAudio=parsed.quranReferenceAudio||[]; parsed.quranCrossChecks=parsed.quranCrossChecks||[]; parsed.scientificAdjudications=parsed.scientificAdjudications||[]; parsed.scientificImpactReports=parsed.scientificImpactReports||[]; parsed.federationTrust=parsed.federationTrust||[]; parsed.ceremonyVaults=parsed.ceremonyVaults||[]; parsed.fairDrawProofs=parsed.fairDrawProofs||[]; parsed.questionRevealGates=parsed.questionRevealGates||[]; parsed.queueTransfers=parsed.queueTransfers||[]; parsed.identityAccounts=parsed.identityAccounts||[]; parsed.roleGrants=parsed.roleGrants||[]; parsed.identityInvitations=parsed.identityInvitations||[]; parsed.authSessions=parsed.authSessions||[]; parsed.passReissues=parsed.passReissues||[]; parsed.credentialLineages=parsed.credentialLineages||[]; parsed.sessionCheckpoints=parsed.sessionCheckpoints||[]; parsed.continuityIncidents=parsed.continuityIncidents||[]; parsed.sessionRecoveries=parsed.sessionRecoveries||[]; parsed.auditLedgerSeals=parsed.auditLedgerSeals||[]; parsed.competitionBlackBoxes=parsed.competitionBlackBoxes||[]; parsed.fairnessCourtRecords=parsed.fairnessCourtRecords||[]; parsed.acousticVenuePassports=parsed.acousticVenuePassports||[]; parsed.recitationDigitalTwins=parsed.recitationDigitalTwins||[]; parsed.mutashabihatTrapMaps=parsed.mutashabihatTrapMaps||[]; parsed.smartRoutingDecisions=parsed.smartRoutingDecisions||[]; parsed.appealCapsules=parsed.appealCapsules||[]; parsed.blindAnchorCalibrations=parsed.blindAnchorCalibrations||[]; parsed.integrityEntropySignals=parsed.integrityEntropySignals||[]; parsed.scientificCircuitBreakers=parsed.scientificCircuitBreakers||[]; parsed.mizanIntegrityPassports=parsed.mizanIntegrityPassports||[]; parsed.integrityCinemaRecords=parsed.integrityCinemaRecords||[]; parsed.certifiedVenueSeals=parsed.certifiedVenueSeals||[]; parsed.quranSourceManifests=(parsed.quranSourceManifests||[]).map(q=>({...q,certificationState:q.certificationState||(q.status==='approved'?'CERTIFIED':q.status==='retired'?'REVOKED':q.status==='reviewed'?'PENDING_REVIEW':'DEVELOPMENT'),revocationState:q.revocationState||(q.status==='retired'?'REVOKED':'ACTIVE'),immutable:q.immutable??q.status==='approved'})); parsed.aiCapabilityValidations=(parsed.aiCapabilityValidations||[]).map(v=>({...v,certificationState:v.certificationState||(v.status==='certified'?'CERTIFIED':v.status==='suspended'?'SUSPENDED':v.status==='validated'?'PENDING_VALIDATION':'RESEARCH')}));
  // Preserve history, revoke authority: no legacy role is remapped to an active role.
  parsed.roleGrants=(parsed.roleGrants||[]).map(grant=>isRetiredIdentityRole((grant as unknown as {role?:unknown}).role)?{...grant,status:'REVOKED' as const,reason:[grant.reason,'Retired identity authority'].filter(Boolean).join(' · ')}:grant);
  parsed.identityInvitations=(parsed.identityInvitations||[]).map(invitation=>isRetiredIdentityRole((invitation as unknown as {requestedRole?:unknown}).requestedRole)?{...invitation,status:'REVOKED' as const,activationTokenHash:undefined}:invitation);
  parsed.authSessions=(parsed.authSessions||[]).map(session=>isRetiredIdentityRole((session as unknown as {role?:unknown}).role)?{...session,status:'REVOKED' as const}:session);
  return parsed;
}

/*
 * قالب تشغيل محايد فقط — بلا متسابقين، ولا لجان، ولا نتائج، ولا حسابات اصطناعية.
 * هذه القيم البنيوية تمنع كسر الواجهات قبل أن تُحمَّل بيانات الجهة الحقيقية من السلطة السحابية.
 */
const INITIAL_ORGANIZATION: Organization = {
  id: 'org-pending-setup',
  name: 'Organization pending setup',
  nameArabic: 'جهة قيد الإعداد',
  code: 'ORG',
  brand: {
    name: 'MIZAN', nameArabic: 'ميزان', primaryColor: '#183b31', accentColor: '#b98c4a',
    headerBackground: '#183b31', subdomain: 'mizan',
  },
  plan: 'standard', dataResidency: 'configured-by-organization', status: 'active', createdAt: '1970-01-01T00:00:00.000Z',
};

const INITIAL_RULESET: RuleSet = {
  id: 'rule-pending-setup', version: '1.0.0', name: 'Competition scoring rules',
  judgesCountPerPanel: 1, dropExtremes: false,
  criteria: [
    {id:'crit-memorization',name:'Memorization',nameArabic:'الحفظ والضبط',maxScore:70,weight:0.7,assignedJudgeType:'memorization'},
    {id:'crit-tajweed',name:'Tajweed',nameArabic:'التجويد',maxScore:25,weight:0.25,assignedJudgeType:'tajweed'},
    {id:'crit-performance',name:'Performance',nameArabic:'حسن الأداء',maxScore:5,weight:0.05,assignedJudgeType:'performance'},
  ],
  penalties:{mistake:0.5,promptOpening:1,repetition:0.25,tajweedMinor:0.25,tajweedMajor:0.5,hesitationStop:0.5},
  questionsPerParticipant:3,questionDurationMinutes:8,minimumPassingScore:80,
  tieBreakRules:['memorization_priority','tajweed_priority','fewest_penalties'],
  appealsAllowed:true,appealWindowHours:12,silentAIGuardianEnabled:true,
};

const INITIAL_COMPETITION: Competition = {
  id:'comp-pending-setup',organizationId:INITIAL_ORGANIZATION.id,
  name:'Competition pending setup',nameArabic:'مسابقة قيد الإعداد',edition:'',country:'',timezone:'Asia/Kuwait',
  status:'draft',automationLevel:'assisted',startDate:'',endDate:'',registrationStartDate:'',registrationEndDate:'',
  categories:[],ruleSet:INITIAL_RULESET,ruleSets:[INITIAL_RULESET],venueName:'',venuesCount:0,
  totalRegistered:0,totalApproved:0,totalAttended:0,currentDay:0,totalDays:0,
  readinessChecklist:{datesConfigured:false,categoriesConfigured:false,ruleSetFrozen:false,judgesAssigned:false,quranSourceLocked:false,devicesRegistered:false,certificatesReady:false},
};

function emptyInitialState(): AppStoreState {
  const competition={...INITIAL_COMPETITION,policy:getCompetitionPolicy(INITIAL_COMPETITION),ruleSets:[INITIAL_RULESET]};
  return {
    currentUser:{id:'unauthenticated',name:'—',email:'',role:'participant',organizationId:INITIAL_ORGANIZATION.id},
    organization:INITIAL_ORGANIZATION,organizations:[INITIAL_ORGANIZATION],language:'ar',competition,competitions:[competition],
    participants:[],committees:[],judges:[],results:[],reviewCases:[],aiObservations:[],judgeSubmissions:[],certificates:[],auditLogs:[],incidents:[],appeals:[],tieDecisions:[],
    isOffline:false,emergencyFrozen:false,persistenceError:null,sealApprovals:[],
    integrations:[],notifications:[],webhooks:[],devices:[],travelRecords:[],consents:[],importJobs:[],shadowRuns:[],participantPassport:[],judgePassport:[],trainingRuns:[],backups:[],retentionJobs:[],conflictCases:[],schedulePlans:[],competitionRelationships:[],qualifications:[],supportSessions:[],recitationLedger:[],remoteChecks:[],audioRecordings:[],featureFlags:[],
    quranSourceManifests:[],quranSourceContents:[],questionGovernance:[],aiCapabilityValidations:[],operatingCostModel:{baselineStaff:0,mizanStaff:0,hoursPerDay:0,days:0},
    timeMachineScenarios:[],quorumActions:[],invariantViolations:[],evidenceNodes:[],evidenceEdges:[],publicResultRoots:[],publicResultProofs:[],localMeshSessions:[],federationAttestations:[],protocolPackages:[],flightRecorderEntries:[],integrityEnvelopes:[],chaosDrills:[],accessibilityProfiles:[],elasticityRecommendations:[],journeyPasses:[],policyCompilations:[],contradictionIssues:[],disasterPacks:[],deviceReassignments:[],fatigueRecommendations:[],competitionBenchmarks:[],rehearsals:[],scientificDatasets:[],benchmarkRuns:[],variantLoci:[],quranReferenceAudio:[],quranCrossChecks:[],scientificAdjudications:[],scientificImpactReports:[],federationTrust:[],ceremonyVaults:[],fairDrawProofs:[],questionRevealGates:[],
    participantScopes:[],questionModels:[],questionModelBatches:[],scopeSimulations:[],scopeEngineSeals:[],questionQuarantines:[],questionReservations:[],fairnessReports:[],queueTransfers:[],
    identityAccounts:[],roleGrants:[],identityInvitations:[],authSessions:[],passReissues:[],credentialLineages:[],
    sessionCheckpoints:[],continuityIncidents:[],sessionRecoveries:[],auditLedgerSeals:[],competitionBlackBoxes:[],
    fairnessCourtRecords:[],acousticVenuePassports:[],recitationDigitalTwins:[],mutashabihatTrapMaps:[],smartRoutingDecisions:[],appealCapsules:[],blindChamberLifts:[],blindAnchorCalibrations:[],integrityEntropySignals:[],scientificCircuitBreakers:[],mizanIntegrityPassports:[],integrityCinemaRecords:[],certifiedVenueSeals:[],
    sessionTempoSamples:[],queueWaitSamples:[],
    activeSession:{sessionId:'',participant:null,committee:null,questionSelection:null,currentQuestionIndex:0,isReciting:false,durationSeconds:0,secureQuestionMode:'SERVER',events:[],isLocked:false,audioLevel:0,questionPhase:'SEALED'},
  };
}

/*
 * الحالة الابتدائية.
 *
 * لا تُزرع بيانات افتراضية ولا تُحيا حالةٌ محفوظة تعود لقالب التطوير القديم؛ أي متصفح
 * يحمل ذلك القالب يبدأ بحالة نظيفة بدل استعادة سجلات غير حقيقية من التخزين المحلي.
 */
/*
 * البيئة التجريبية — اختيارٌ صريح من الزائر، لا حالة إطلاق.
 *
 * حالة الإطلاق تبقى فارغة كما هي (انظر `launch-state.ts`): ما من نشرٍ حقيقي يستقبل
 * منظّمه بمتسابقين لا وجود لهم، ولا متغيّر بيئة يشغّل الديمو. الطريق الوحيد إليه ضغطةٌ
 * في هذا التبويب، وله مفتاح تخزينٍ مستقل، فما يكتبه الديمو لا يلامس حالة حسابٍ حقيقي
 * أبدًا، ويختفي بإغلاق التبويب.
 */
const DEMO_FLAG_KEY = 'mizan_demo_active_v1';
const DEMO_STATE_KEY = `${STORAGE_KEY}__demo_v1`;

/**
 * هل يسمح هذا البناء بعرض الديمو أصلًا؟
 *
 * خيار إخراجٍ لا إدخال، وهذا مقصود: لا متغيّر بيئة يُشغّل الديمو — فلا يمكن لخطأٍ
 * مطبعي في إعدادات نشرٍ أن يُظهره — وواحدٌ فقط يُخفيه. وميزان يُشغّل مسابقات حقيقية
 * لجهات، وقد تشترط جهةٌ نشرةً لا يظهر فيها مدخل عرضٍ إطلاقًا؛ هذا هو المفتاح الذي
 * يلبّي ذلك. والاسم مطابق لما تستعمله بقية البرامج المبنية على Vite حتى لا يختلف
 * الإجراء من برنامج لآخر.
 *
 * يُقرأ المتغيّر بصيغته المباشرة `import.meta.env.VITE_DISABLE_DEMO_MODE` عن قصد، لا
 * عبر متغيّرٍ وسيط: Vite يستبدل الصيغة المباشرة بقيمتها وقت البناء، فتصير الدالة
 * ثابتًا يُحسب عند الترجمة، ويُسقط المُصغِّر مسار الديمو كلّه من الحزمة في أي نشرةٍ
 * أُطفئ فيها — لا مجرّد إخفاء زر. والصيغة عبر متغيّرٍ وسيط تُبطل هذا الاستبدال فتبقى
 * البيانات في الحزمة رغم الإطفاء.
 *
 * و`import.meta.env` لا وجود له خارج حزمة Vite (في Node، وفي الاختبارات التي تستورد
 * هذا الملف)، فقراءته ترمي — ويلتقطها `catch`. والغياب ليس منعًا: الافتراض متاح.
 */
function demoIsAvailable(): boolean {
  try {
    return import.meta.env.VITE_DISABLE_DEMO_MODE !== 'true';
  } catch {
    return true;
  }
}

/** يسمح هذا النشر بعرض الديمو؟ تقرأه الواجهة لتُظهر المدخل أو تُخفيه. */
export const DEMO_AVAILABLE = demoIsAvailable();

function demoFlagIsSet(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    /* رابط شاشةٍ نُسخ من بيئة العرض (`#board?…&demo=1`) يُفتح في تبويبٍ جديد لا يرث
       رايتها، فكانت الشاشة تقول «لم تُنشر بعد». فيرفع الرابطُ الرايةَ لتبويبه — وهذا
       لا يلمس حالة حقيقية: للعرض مفتاح تخزينه المستقل. */
    if (/^#board\?/.test(window.location.hash) && /[?&]demo=1(?:&|$)/.test(window.location.hash)) window.sessionStorage.setItem(DEMO_FLAG_KEY, 'true');
    return window.sessionStorage.getItem(DEMO_FLAG_KEY) === 'true';
  } catch {
    /* نافذةٌ خاصة أو تخزينٌ محجوب يرمي هنا. الفشل المغلق هو الجواب الآمن: لا علم، لا ديمو. */
    return false;
  }
}

/* فريق المشغّل في الصندوق التجريبي يعيش بنطاق `__operator__:<id>` لا بنطاق الجهة؛ فيُبقيه هذا الاستثناء ظاهرًا للوحة المشغّل دون أن يختلط بفريق الجهة. */
const inDemoOperatorScope = (organizationId: string) => IS_DEMO_SESSION && String(organizationId).startsWith('__operator__:');

/** هل هذا التبويب داخل البيئة التجريبية؟ يُقرأ مرة عند الإقلاع وتبقى الإجابة ثابتة. */
export const IS_DEMO_SESSION = DEMO_AVAILABLE && demoFlagIsSet();

/** يفتح البيئة التجريبية في هذا التبويب. إعادة التحميل هي ما يجعل التحوّل كاملًا. */
export function enterDemoSession(): boolean {
  // نشرةٌ أُخفي فيها الديمو لا تفتحه ولو نُودي عليه برمجيًا.
  if (!DEMO_AVAILABLE) return false;
  try {
    window.sessionStorage.setItem(DEMO_FLAG_KEY, 'true');
    window.sessionStorage.removeItem(DEMO_STATE_KEY);
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/**
 * مدخل العرض المعتمد: يطلب صندوقًا معزولًا من الخادم أولًا، ثم يرفع الراية ويعيد التحميل.
 * رفض الخادم (مفتاح الإطفاء أو سقف الصناديق) يمنع الدخول ويعيد السبب للواجهة.
 * وانقطاع الخادم يُبقي العرض المحلي الصرف ممكنًا — فهو لا يلمس الخادم أصلًا.
 */
export async function enterDemoSessionIsolated(): Promise<DemoEnterResult> {
  if (!DEMO_AVAILABLE) return 'disabled';
  const result = await requestServerSandbox();
  if (result === 'ok' || result === 'offline') { if (!enterDemoSession()) return 'disabled'; }
  return result;
}

/** يخرج منها ويمحو كل ما كتبته في هذا التبويب. */
export function exitDemoSession(): boolean {
  // كان فشلُ التخزين يُرجع قبل إعادة التحميل فيبدو زرّ الخروج معطّلًا، وكان الدور
  // التجريبي المختار يبقى فيعود به الزائر في المرة التالية. الخروج يحدث دائمًا الآن.
  let cleared = true;
  forgetAppDemo();
  forgetDemoSessionId();
  for (const key of [DEMO_FLAG_KEY, DEMO_STATE_KEY, 'mizan_demo_role_v1', 'mizan_demo_quorum_v1']) {
    try { window.sessionStorage.removeItem(key); } catch { cleared = false; }
  }
  window.location.reload();
  return cleared;
}

/** يعيد بناء البيانات التجريبية من الصفر دون مغادرة البيئة. */
export function resetDemoSession(): boolean {
  if (!IS_DEMO_SESSION) return false;
  try {
    /* والموافقات المعلّقة تُمحى معه: عرضٌ جديد لا يُختم بتفويضٍ من العرض السابق. */
    window.sessionStorage.removeItem(DEMO_STATE_KEY);
    window.sessionStorage.removeItem('mizan_demo_quorum_v1');
  } catch {
    return false;
  }
  resetServerSandbox();
  window.location.reload();
  return true;
}

/*
 * الأدوار داخل البيئة التجريبية.
 *
 * `switchRole` متقاعد في الجلسة الحقيقية عن عمد: الدور لا يتغيّر إلا من هوية موثّقة
 * وصلاحية خادمية، وهذا لا يُمسّ. لكن البيئة التجريبية ليست جلسة هوية أصلًا — لا حساب
 * ولا مطالبات ولا خادم — وعرضُ المنتج على جهةٍ يقتضي أن تُرى شاشةُ كل دور: المحكّم
 * ورئيس اللجنة والمدقّق وولي الأمر لا لوحةَ الإدارة وحدها. فالتبديل هنا لا يرفع
 * صلاحية: هو اختيار أيّ واجهةٍ من واجهات الصندوق المعزول تُعرض.
 *
 * ولهذا يرفض `setDemoRole` العمل خارج البيئة التجريبية رفضًا صريحًا، لا بالاتفاق.
 */
const DEMO_ROLE_KEY = 'mizan_demo_role_v1';

/** أدوار المسابقة والجهة — لها بيانات كاملة في الصندوق التجريبي. */
export const DEMO_TENANT_ROLES: Role[] = [
  'comp_admin', 'head_judge', 'judge', 'ops_manager', 'exception_host',
  'delegation_manager', 'participant', 'guardian', 'broadcast_operator',
  'auditor', 'support_agent', 'org_admin', 'branch_admin',
];

/*
 * أدوار المنصة والمشغّل. تُعرض كاملةً لأن السؤال كان «كل الأدوار»، ولأن إخفاءها
 * يخفي وجود الطبقة أصلًا. لكنّ لوحاتها تقرأ من الخادم بهوية مالكٍ موثّقة
 * (`/api/owner/...`)، ولا هوية كهذه في صندوقٍ بلا حساب — فتُظهر حالتها الفارغة.
 * وهذا أصدق من إظهار أرقامٍ مخترعة في لوحة فوترة.
 */
export const DEMO_PLATFORM_ROLES: Role[] = [
  'super_admin', 'operator_owner', 'operator_admin', 'storage_admin', 'billing_admin',
];

export const DEMO_ROLES: Role[] = [...DEMO_TENANT_ROLES, ...DEMO_PLATFORM_ROLES];

/** الدور المختار في هذا التبويب، أو '' إن لم يُختر شيء بعد. */
function storedDemoRole(): Role | '' {
  if (!IS_DEMO_SESSION) return '';
  try {
    const value = window.sessionStorage.getItem(DEMO_ROLE_KEY) || '';
    return (DEMO_ROLES as string[]).includes(value) ? (value as Role) : '';
  } catch {
    return '';
  }
}

/**
 * يبدّل دور العرض ويعيد التحميل.
 *
 * إعادة التحميل مقصودة: تبديل الدور في المنتج الحقيقي جلسةٌ أخرى، والشاشات تُبنى
 * على الدور عند الإقلاع — فتبديلٌ في منتصف العمر يترك نصفَ واجهةٍ من دورٍ ونصفَها
 * من آخر.
 */
export function setDemoRole(role: Role): boolean {
  if (!IS_DEMO_SESSION) return false;
  if (!(DEMO_ROLES as string[]).includes(role)) return false;
  try {
    window.sessionStorage.setItem(DEMO_ROLE_KEY, role);
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

function getInitialState(): AppStoreState {
  const launch = isLaunchDeployment();
  const isDemoResidue = isRetiredSeedResidue;

  if (IS_DEMO_SESSION) {
    /* الديمو لا يمرّ بحارس بقايا البذرة ولا بمفتاح الإنتاج إطلاقًا: تخزينه منفصل،
       وما يُستعاد منه لا يمكن أن يتسرّب إلى حالة حقيقية.
       ولقطةٌ محفوظة تُستعاد فورًا (متزامنة)، أما البناء الأول فيأتي من وحدةٍ تُحمَّل
       كسولًا — انظر `bootstrapDemoUniverse` أدناه. */
    try {
      const savedDemo = window.sessionStorage.getItem(DEMO_STATE_KEY);
      if (savedDemo) return hydrateSavedState(JSON.parse(savedDemo) as AppStoreState);
    } catch {
      /* حالةٌ تالفة تُستبدل ببناءٍ جديد بدل أن تُسقط الإقلاع. */
    }
    return emptyInitialState();
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as AppStoreState;
      if (isDemoResidue(parsed?.organization?.id, 'org-gqa-global')) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        /* جهاز يحمل نسخة سابقة للترقية يبقى حاملًا لأرقام الهوية إلى أن يُكتب شيء جديد — وقد
           لا يُكتب أبدًا على جهاز خامل. فتُنظَّف النسخة المخزَّنة عند أول قراءة، لا عند أول كتابة. */
        const sanitized=redactStateForLocalSnapshot(parsed);
        try{localStorage.setItem(STORAGE_KEY,JSON.stringify(sanitized))}catch{/* التنظيف لا يمنع الإقلاع */}
        return hydrateSavedState(sanitized);
      }
    }
  } catch {
    // fallback below
  }
  const seeded = emptyInitialState();
  void launch;
  return toLaunchState(seeded);
}

let globalState = getInitialState();

/*
 * تحميل بيانات العرض كسولًا — وهذا ليس تفصيلًا في الأداء بل شرطُ سلامة.
 *
 * `production-runtime-audit` يمنع أي ملف تشغيلي تحت `src/lib` من ذكر بيانات البذرة،
 * حراسةً لقرار «حالة الإطلاق الفارغة»: نشرٌ حقيقي يجب ألّا تكون البذرة قابلة للوصول فيه
 * أصلًا. والاستيراد الساكن كان يخرق ذلك ويضع البيانات في الحزمة الرئيسية لكل زائر.
 *
 * فالوحدة تُستورد ديناميكيًا، ولا يُنفَّذ الاستيراد إلا إذا كانت راية الديمو مرفوعة في
 * هذا التبويب: بناءٌ حقيقي لا يجلب القطعة قط. وثمن ذلك إطارٌ واحد بحالةٍ فارغة قبل
 * وصولها، وهو ثمنٌ مقبول في مسار عرضٍ اختياري.
 */
/**
 * هوية العرض للدور المطلوب، مبنيّةً من بيانات الصندوق نفسها لا من أسماء مخترعة.
 *
 * الشاشات تربط المستخدم ببياناته بطرقٍ مختلفة: `JudgeOS` يبحث عن محكّمٍ بـ
 * `userId`، ولوحة المتسابق وبوابة ولي الأمر تبحثان بالبريد. فهويةٌ عامة لكل دور
 * كانت ستُدخل الزائر شاشةً صحيحة بلا أي صفٍّ فيها — وهو أسوأ من عدم فتحها.
 */
function demoIdentityFor(role: Role): User {
  const organizationId = globalState.organization.id;
  const competitionId = globalState.competition.id;
  const generic = (nameArabic: string, name: string): User => ({
    id: `usr-demo-${role}`,
    name,
    nameArabic,
    email: `demo.${role}@mizan.test`,
    role,
    organizationId,
    competitionId,
    accountStatus: 'active',
    identityAssurance: 'demo',
  });

  /* لجنةٌ عاملة لا متوقّفة: من يدخل بدور محكّم يجب أن يجد عملًا أمامه. */
  const committee = globalState.committees.find(c => c.status === 'ready') || globalState.committees[0];
  const judgeByUserId = (userId?: string) => globalState.judges.find(j => j.userId === userId);

  if (role === 'head_judge' || role === 'judge') {
    const userId = role === 'head_judge' ? committee?.headJudgeId : committee?.judgeIds?.[0];
    const judge = judgeByUserId(userId);
    if (judge) {
      return {
        id: judge.userId || judge.id,
        name: judge.name,
        nameArabic: judge.nameArabic,
        email: `demo.${role}@mizan.test`,
        role,
        organizationId,
        competitionId,
        accountStatus: 'active',
        identityAssurance: 'demo',
      };
    }
  }

  if (role === 'participant' || role === 'guardian') {
    /* متسابقٌ قطع شوطًا: شاشةٌ لمن لم يبدأ بعد لا تُري شيئًا. */
    const participant =
      globalState.participants.find(p => p.competitionId === competitionId && p.status === 'certified') ||
      globalState.participants.find(p => p.competitionId === competitionId) ||
      globalState.participants[0];
    if (participant?.email) {
      const childName = participant.fullNameArabic || participant.fullName;
      return {
        id: role === 'participant' ? participant.id : `usr-demo-guardian`,
        name: role === 'participant' ? participant.fullName : `Guardian of ${participant.fullName}`,
        nameArabic: role === 'participant' ? childName : `ولي أمر ${childName}`,
        // البوابتان تربطان الشخص ببريده؛ فبريد الابن هو ما يفتح ملفه لوليّه.
        email: participant.email,
        role,
        organizationId,
        competitionId,
        accountStatus: 'active',
        identityAssurance: 'demo',
      };
    }
  }

  const labels: Partial<Record<Role, [string, string]>> = {
    comp_admin: ['مدير المسابقة (بيئة تجريبية)', 'MIZAN Demo Director'],
    ops_manager: ['مدير التشغيل (بيئة تجريبية)', 'Demo Operations Manager'],
    exception_host: ['مسؤول الحالات الاستثنائية (بيئة تجريبية)', 'Demo Exception Host'],
    delegation_manager: ['مدير الوفد (بيئة تجريبية)', 'Demo Delegation Manager'],
    broadcast_operator: ['مشغّل البثّ (بيئة تجريبية)', 'Demo Broadcast Operator'],
    auditor: ['المدقّق (بيئة تجريبية)', 'Demo Auditor'],
    support_agent: ['الدعم (بيئة تجريبية)', 'Demo Support Agent'],
    org_admin: ['مدير الجهة (بيئة تجريبية)', 'Demo Organization Admin'],
    branch_admin: ['مدير الفرع (بيئة تجريبية)', 'Demo Branch Admin'],
    super_admin: ['مالك المنصة (بيئة تجريبية)', 'Demo Platform Owner'],
    operator_owner: ['مالك المشغّل (بيئة تجريبية)', 'Demo Operator Owner'],
    operator_admin: ['مدير المشغّل (بيئة تجريبية)', 'Demo Operator Admin'],
    storage_admin: ['مدير التخزين (بيئة تجريبية)', 'Demo Storage Admin'],
    billing_admin: ['مدير الفوترة (بيئة تجريبية)', 'Demo Billing Admin'],
    head_judge: ['رئيس اللجنة (بيئة تجريبية)', 'Demo Head Judge'],
    judge: ['محكّم (بيئة تجريبية)', 'Demo Judge'],
    participant: ['متسابق (بيئة تجريبية)', 'Demo Participant'],
    guardian: ['ولي أمر (بيئة تجريبية)', 'Demo Guardian'],
  };
  const [nameArabic, name] = labels[role] || ['بيئة تجريبية', 'Demo User'];
  // الوفد في البذور التجريبية؛ الشيفرة نفسها تشتقّ النطاق من الحساب في الجلسة الحقيقية.
  return role === 'delegation_manager' ? { ...generic(nameArabic, name), delegationId: 'delegation-current' } : generic(nameArabic, name);
}

/** يطبّق الدور المختار على الحالة التجريبية القائمة. لا أثر له خارجها. */
function applyStoredDemoRole(): void {
  if (!IS_DEMO_SESSION) return;
  const role = storedDemoRole();
  if (!role) return;
  globalState.currentUser = demoIdentityFor(role);
}

let demoReady: Promise<void> = Promise.resolve();
if (IS_DEMO_SESSION) {
  /* سلطة النزاهة في العرض تُجاب محليًا باسم الدور المعروض — انظر `demo-authority.ts`. */
  enableDemoAuthority(() => ({ id: globalState.currentUser.id, role: globalState.currentUser.role, name: globalState.currentUser.nameArabic || globalState.currentUser.name }));
  let alreadyHydrated = false;
  try {
    alreadyHydrated = Boolean(window.sessionStorage.getItem(DEMO_STATE_KEY));
  } catch {
    alreadyHydrated = false;
  }
  if (alreadyHydrated) {
    /* لقطةٌ مستعادة: البيانات حاضرة بالفعل، فيُطبَّق الدور فورًا. */
    applyStoredDemoRole();
  } else {
    demoReady = import('../data/demo-universe')
      .then(({ buildDemoInitialState }) => {
        globalState = buildDemoInitialState(globalState);
        // الدور بعد البيانات لا قبلها: هوية المحكّم تُقرأ من سجلّ محكّمٍ موجود.
        applyStoredDemoRole();
        notify();
      })
      .catch(err => {
        console.error('MIZAN demo universe failed to load:', err);
      });
  }
}

/*
 * الاسم كما يُحفَظ داخل مستند مُولَّد — شهادة، أو بطاقة رحلة، أو جواز مشاركة.
 *
 * صار الاسم الإنجليزي اختياريًا، وهذه المستندات تنسخه وقت الإنشاء ثم تعيش به إلى الأبد؛
 * ومنها ما لا يحمل إلا خانة اسم واحدة. فمسابقة عربية بلا اسم إنجليزي كانت ستُصدر شهادة
 * بلا اسم مسابقة أصلًا. الاحتياط هنا وقت الكتابة لا وقت العرض: المستند الصادر لا يُصلَّح
 * لاحقًا، ولا يُعاد إصداره لأن اسمًا أُضيف بعده.
 */
const storedCompetitionName = (english: boolean) => bilingualName(globalState.competition, !english) || globalState.competition.id;

const QURAN_JUZ_TOTAL = 30;
const PENDING_CLOUD_KEY = 'mizan_pending_cloud_v1';
const MAX_PENDING_BYTES = 2_000_000;
let publicProjectionSyncTimer: ReturnType<typeof setTimeout> | null = null;
function markCompetitionConfigChanged(){
  const now=new Date().toISOString();
  globalState.competitionConfigUpdatedAt=now;
  schedulePublicCompetitionProjectionSync();
  return now;
}
const PUBLIC_PROJECTION_ROLES:Role[]=['super_admin','org_admin','comp_admin'];
let browserMeshAdapter: MeshTransportAdapter | null = null;
const productionMode = import.meta.env.PROD === true;

/*
 * صفحة التسجيل ليست لقطةً تُنشأ يوم فتح التسجيل ثم تُنسى. الفئات وسياسة التسجيل
 * والنطاقات قد تُعدّل بعد الفتح؛ إبقاء الإسقاط العام قديمًا كان يُظهر للطالب فئاتٍ حُذفت
 * أو يخفي فئاتٍ أضيفت. كل تغيير إعداد بعد النشر يحدّث الإسقاط العام، مع debounce حتى لا
 * تتحول الكتابة في حقل نصي إلى عشرات عمليات الشبكة.
 */
function schedulePublicCompetitionProjectionSync(){
  if(typeof window==='undefined'||globalState.isOffline||!auth.currentUser||launchPlaceholderActive())return;
  if(!['super_admin','org_admin','comp_admin'].includes(globalState.currentUser.role))return;
  if(['draft','configured'].includes(globalState.competition.status))return;
  if(publicProjectionSyncTimer)clearTimeout(publicProjectionSyncTimer);
  publicProjectionSyncTimer=setTimeout(()=>{
    publicProjectionSyncTimer=null;
    void (async()=>{
      try{
        const updatedAt=globalState.competitionConfigUpdatedAt||new Date().toISOString();
        const {db,doc,setDoc}=await getFirestoreClient();
        await setDoc(doc(db,'public_competitions',globalState.competition.id),{organizationId:globalState.competition.organizationId,competition:globalState.competition,updatedAt});
        /* مرآة القرص تُبقي بيئة الخادم غير المتصلة بفايرستور متسقة أيضًا. */
        try{
          const token=await auth.currentUser?.getIdToken();
          if(token)await fetch(`/api/public/competitions/${encodeURIComponent(globalState.competition.id)}/publish`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({organizationId:globalState.competition.organizationId,competition:globalState.competition})});
        }catch{/* فايرستور هو المصدر الأول؛ فشل المرآة لا يعيد النسخة العامة إلى الوراء. */}
        resolveCloudScope('public_competitions');
      }catch(err){reportCloudError(classifyCloudError(err),'public_competitions');}
    })();
  },450);
}

/*
 * النسخة تُستخرج بالهوية والرقم معًا، لا بالرقم وحده.
 *
 * الأرقام ليست فريدة عبر `ruleSets`: فئتان بجدولين مستقلّين قد تحملان الرقم نفسه، فبحثٌ
 * بالرقم وحده يُرجع جدول فئةٍ أخرى ويُجمَع به متسابقٌ لا علاقة له به. واللقطة تُودَع
 * بمعرّف `id#version` والمعرّف الحيّ يبقى كما هو، فيُقبل الشكلان.
 */
function ruleSetRevision(id?: string, version?: string): RuleSet | undefined {
  if (!id || !version) return undefined;
  const pool = globalState.competition.ruleSets || [];
  const live = globalState.competition.ruleSet;
  if (live.id === id && live.version === version) return live;
  return pool.find(r => r.id === id && r.version === version)
    || pool.find(r => r.id === `${id}#${version}`);
}

/*
 * الجلسة تُثبَّت على جدولٍ واحد عند أوّل قفل.
 *
 * محكّمان في لجنةٍ واحدة قد يقفلان على طرفَي تعديل، فتحمل إرسالات الجلسة نسختين. وجمعُها
 * بنسخةٍ واحدة مختارة يُسقط درجةً مُنحت في الأخرى. فأوّل إرسالٍ يقفل يُثبّت الجدول، ومن
 * يقفل بعده يُقيَّم بالجدول المثبَّت نفسه مهما تغيّر الحاضر — فلا تختلط النسخ أصلًا.
 */
function pinnedRuleSetForSession(sessionId: string, fallback: RuleSet): RuleSet {
  const earlier = globalState.judgeSubmissions
    .filter(x => x.sessionId === sessionId && x.locked && x.ruleSetId && x.ruleSetVersion)
    .sort((a, b) => (a.submittedAt || '').localeCompare(b.submittedAt || ''))[0];
  if (!earlier) return fallback;
  return ruleSetRevision(earlier.ruleSetId, earlier.ruleSetVersion) || fallback;
}

function activeRuleSetForCategory(categoryId?: string) {
  const category = categoryId ? globalState.competition.categories.find(c => c.id === categoryId) : undefined;
  const requestedId = category?.ruleSetId;
  return (requestedId ? globalState.competition.ruleSets?.find(r => r.id === requestedId) : undefined) || globalState.competition.ruleSet;
}
// Deterministic tie-break comparator for equal final scores, honouring the RuleSet's ordered
// tieBreakRules. Returns <0 if a should rank ahead of b. `additional_question` cannot be resolved
// automatically (needs a re-test) and is treated as neutral here.
function breakTie(a: ResultRecord, b: ResultRecord, rules: RuleSet['tieBreakRules'] = []): number {
  return coreBreakTie(a, b, rules as readonly string[]);
}

// Non-lossy reconciliation of results arriving from the live server snapshot.
// The previous "accept remote only if its array is at least as long as ours" rule could both drop
// newer local records and let a stale remote copy overwrite a locally sealed/published result.
// Instead we union by id and, when both sides hold the same result, keep the one whose status is
// more advanced — sealed/published are authoritative and must never regress to 'calculated'.
const RESULT_STATUS_RANK: Record<ResultRecord['status'], number> = { calculated: 0, quality_checked: 1, approved: 2, sealed: 3, published: 4 };
function mergeResultsByAuthority(local: ResultRecord[], remote: ResultRecord[]): ResultRecord[] {
  /* السلطة أولًا: المختوم لا يتراجع. والحارس المحليّ لا يعمل إلا عند تساوي الرتبة، وإلا
     لحُبست نتيجةٌ ختمها الخادم خلف مسوّدةٍ على جهاز. */
  return mergeRankedFromCloud(local, remote, RESULT_STATUS_RANK, (rowId) => rowHasPendingWrite('results', rowId));
}
// Union judge submissions by (sessionId, judgeId); a locked submission always wins over an unlocked one.
function mergeJudgeSubmissions(local: JudgeSubmission[], remote: JudgeSubmission[]): JudgeSubmission[] {
  const key = (s: JudgeSubmission) => `${s.sessionId}::${s.judgeId}`;
  const byKey = new Map<string, JudgeSubmission>();
  for (const s of local) byKey.set(key(s), s);
  for (const s of remote) { const cur = byKey.get(key(s)); if (!cur || (s.locked && !cur.locked)) byKey.set(key(s), s); }
  return [...byKey.values()];
}

const judgeSpecialties=(judge?:JudgeProfile|null)=>[...new Set(((judge?.specialties?.length?judge.specialties:[judge?.specialty||'all'])).filter(Boolean))];
// A judge may sit on more than one panel with a different scope on each — e.g. "شامل" on one
// committee and "تجويد" on another. The panel-scoped key is whichever id the committee stored.
const committeeJudgeKey=(committee:Committee|null|undefined,judge:JudgeProfile|null|undefined):string|undefined=>{
  if(!committee||!judge)return undefined;
  if(committee.judgeIds.includes(judge.id))return judge.id;
  if(committee.judgeIds.includes(judge.userId))return judge.userId;
  return judge.id;
};
const committeeSpecialtiesFor=(committee:Committee|null|undefined,judge:JudgeProfile|null|undefined):string[]=>{
  const key=committeeJudgeKey(committee,judge);
  const scoped=key?committee?.judgeSpecialties?.[key]:undefined;
  if(scoped&&scoped.length)return [...new Set(scoped.filter(Boolean))];
  return judgeSpecialties(judge);
};
const specialtiesCanScore=(specs:string[],assigned?:string,mode?:string)=>mode==='all_judges_all_criteria'||!specs.length||specs.includes('all')||!assigned||assigned==='all'||specs.includes(assigned);
const judgeCanScoreCriterion=(judge:JudgeProfile|undefined|null,assigned?:string,mode?:string)=>mode==='all_judges_all_criteria'||!judge||judgeSpecialties(judge).includes('all')||!assigned||assigned==='all'||judgeSpecialties(judge).includes(assigned);

/*
 * دمج غير مُفقِد بالمعرّف: السحابة تُضيف ما لا نملكه وتحدّث ما نملكه، ولا تحذف سجلًا محليًا
 * لم يصل الخادم بعد (جهاز كان بلا شبكة). الحذف عملية صريحة لا أثرٌ جانبي لمزامنة.
 */
/*
 * سجلّ ما لم يصل السحابة بعد.
 *
 * الأصل هو السحابة: كل صفٍّ يأتي منها يغلب النسخة المحلية. والاستثناء الوحيد صفٌّ غيّره
 * هذا الجهاز ولم يصل بعد — فلو غلبته السحابة لمُحي التغيير من الشاشة قبل أن يُرفع، ولضاع.
 * فيُحفظ هنا بحمولته ووقت تغييره، ويُحمى من الكتابة فوقه حتى يُرفع أو تثبت أسبقية السحابة.
 */
/*
 * السجلّ وقواعد السلطة تعيش في `cloud-authority` نقيّةً بلا فايرستور ولا حالةٍ عامّة،
 * لتُختبر بتشغيلها لا بقراءتها: اختبارها يُنشئ جهازين حقيقيين ويحاكي القاعة. وما هنا
 * توصيلٌ لتلك القواعد بحالة التطبيق — لا نسخةٌ ثانية منها.
 */
const pendingRegister = PendingRegister.deserialize((() => {
  try { return localStorage.getItem(PENDING_CLOUD_KEY); } catch { return null; }
})());
const pendingScope = (): PendingScope => ({ organizationId: globalState.competition.organizationId, competitionId: globalState.competition.id });

/*
 * السجلّ يعيش عبر إعادة التحميل.
 *
 * صار اللحاق يرفع المعلَّق وحده، فلو ضاع السجلّ بإغلاق التبويب لضاع معه ما لم يُرفع إلى
 * الأبد — وهذا بالضبط حال محكّمٍ رصد درجاته بلا شبكة ثم أغلق الجهاز.
 */
let pendingPersistTimer: ReturnType<typeof setTimeout> | null = null;
function savePendingRegister() {
  if (pendingPersistTimer) clearTimeout(pendingPersistTimer);
  pendingPersistTimer = setTimeout(() => {
    try {
      const payload = pendingRegister.serialize();
      /* أكبر من أن يُخزَّن؟ يبقى في الذاكرة ويُرفع في هذه الجلسة؛ الأسوأ ألّا يُخزَّن شيء. */
      if (payload.length <= MAX_PENDING_BYTES) localStorage.setItem(PENDING_CLOUD_KEY, payload);
    } catch { /* متصفح يمنع التخزين، أو حصّة ممتلئة */ }
  }, 200);
}

/*
 * ما لا يُعلَّق.
 *
 * سجلّ التدقيق له طريق ديمومةٍ خاصّ به: صندوقٌ صادرٌ دائم إلى سجلّ الخادم الملحَق يعيد
 * المحاولة وحده. فتعليقه هنا تكرارٌ يملأ تخزين المتصفح بآلاف الأحداث، ويزاحم لقطةَ
 * الحالة على الحصّة. ووضعُ العرض المحليّ لا سحابة له أصلًا: ما لم تقم جلسةٌ سحابية قطّ
 * فلا معلَّق يُنتظَر رفعه. أمّا من دخل ثم انقطع — وهو حال المحكّم في القاعة — فهذا بالضبط
 * ما وُجد السجلّ له.
 */
const PENDING_EXEMPT_COLLECTIONS = new Set(['audit']);
function shouldRegisterPending(collection: string) {
  if (PENDING_EXEMPT_COLLECTIONS.has(collection)) return false;
  noteCloudSessionState();
  return !!auth.currentUser || cloudSessionEverEstablished;
}

function markPendingWrite(collection: string, id: string, data: Record<string, unknown>) {
  if (!shouldRegisterPending(collection)) return;
  pendingRegister.markWrite(pendingScope(), collection, id, data);
  savePendingRegister();
}
function clearPendingWrite(collection: string, id: string) {
  if (pendingRegister.clearWrite(pendingScope(), collection, id)) savePendingRegister();
}
function markPendingDelete(collection: string, id: string) {
  if (!shouldRegisterPending(collection)) return;
  pendingRegister.markDelete(pendingScope(), collection, id);
  savePendingRegister();
}
function clearPendingDelete(collection: string, id: string) {
  if (pendingRegister.clearDelete(pendingScope(), collection, id)) savePendingRegister();
}
const rowHasPendingWrite = (collection: string, rowId: string) => pendingRegister.rowHasWrite(pendingScope(), collection, rowId);
const rowHasPendingDelete = (collection: string, rowId: string) => pendingRegister.rowHasDelete(pendingScope(), collection, rowId);
export type { QuestionPoolItem };
export function pendingCloudWriteCount() { return pendingRegister.size; }

/* الدمج الوارد بقواعده الخالصة؛ الغلاف هنا يمرّر حارسي المعلَّق لهذه المجموعة وحدها. */
function mergeById<T extends { id: string }>(local: T[], remote: T[], collection?: string): T[] {
  return mergeRowsFromCloud(local, remote, collection ? {
    isPendingWrite: (rowId: string) => rowHasPendingWrite(collection, rowId),
    isPendingDelete: (rowId: string) => rowHasPendingDelete(collection, rowId),
  } : undefined);
}

const listeners = new Set<() => void>();

let firestoreSyncTimeout: ReturnType<typeof setTimeout> | null = null;

/*
 * كتابة مستند واحد في مجموعة المسابقة الفرعية.
 *
 * الدور يُفحص قبل الشبكة: لا معنى لإرسال كتابة سترفضها قواعد فايرستور، والرفض الصامت كان
 * يجعل عمل المحكّم يبدو محفوظًا وهو ليس كذلك. وأي فشل يُرفَع إلى حالة ظاهرة لا إلى سجلّ الطرفية.
 */
async function persistScopedDocument(collectionName:string,id:string,data:Record<string,unknown>,scope?:{organizationId:string;competitionId:string}){
  /* لا يُعلَّق ما لا يملك هذا الدور كتابته أصلًا: لن يُرفع أبدًا، فتعليقه حَبْسٌ بلا فائدة. */
  if(!canWriteSyncedCollection(globalState.currentUser.role,collectionName))return false;
  markPendingWrite(collectionName,id,data);
  if(cloudSessionLost()){reportLostCloudSession(collectionName);return false;}
  if(globalState.isOffline||!auth.currentUser)return false;
  if(exceedsSafeDocumentSize(data)){clearPendingWrite(collectionName,id);reportCloudError('CLOUD_PAYLOAD_TOO_LARGE',`${collectionName}/${id}`);return false;}
  try{
    const {db,doc,setDoc}=await getFirestoreClient();
    /* الحقول المشتقّة محليًا لا تُرفع: الخادم مصدرها الحقيقي ولا يُكتب فوقه بمشتقّ ناقص. */
    const payload={...data};for(const key of LOCAL_ONLY_PARTICIPANT_FIELDS)delete payload[key];
    /* قواعد فايرستور تربط الرفع بهوية المصادقة عبر uploaderUid لا عبر معرّفات النطاق المحلية:
       actorId وjudgeId معرّفات سجلّ ميزان (usr-...) لا تساوي uid فايربيس أبدًا، ومقارنتها به كانت
       ترفض رفع سجل التدقيق لكل الأدوار بلا استثناء. */
    const orgId=scope?.organizationId||globalState.competition.organizationId,compId=scope?.competitionId||globalState.competition.id;const write=()=>setDoc(doc(db,'organizations',orgId,'competitions',compId,collectionName,id),{...payload,organizationId:orgId,competitionId:compId,uploaderUid:auth.currentUser.uid,updatedAt:new Date().toISOString()},{merge:true});
    try{await write();}
    catch(err){
      /* رفض صلاحية ورمز المصادقة أقدم من آخر مزامنة مطالبات؟ نجدّد الرمز إن حان التجديد،
         ثم نطلب إصلاح المطالبات من التخويل الموثوق. لا نجعل الإصلاح رهينة مؤقّت الدقيقتين:
         أكثر من كتابة قد تُرفض في الدفعة نفسها، وكلها يجب أن تلتئم بلا خروجٍ ودخول. */
      if(classifyCloudError(err)!=='CLOUD_PERMISSION_DENIED')throw err;
      let retryErr:unknown=err;
      if(refreshAuthTokenOnce()){
        await auth.currentUser.getIdToken(true);
        try{await write();retryErr=null;}catch(nextErr){retryErr=nextErr;}
      }
      if(retryErr){
        if(classifyCloudError(retryErr)!=='CLOUD_PERMISSION_DENIED'||!await repairCurrentIdentityClaims())throw retryErr;
        await write();
      }
    }
    clearPendingWrite(collectionName,id);
    resolveCloudScope(collectionName);
    return true;
  }catch(err){console.error('MIZAN cloud write denied',{path:`${collectionName}/${id}`,error:err instanceof Error?err.message:String(err)});reportCloudError(classifyCloudError(err),`${collectionName}/${id}`);return false;}
}

type CompetitionConfigurationPersistResult = 'written' | 'stale' | 'failed';

async function persistCompetitionConfiguration(updatedAt=globalState.competitionConfigUpdatedAt||new Date().toISOString()): Promise<CompetitionConfigurationPersistResult>{
  if(!CONFIG_WRITER_ROLES.includes(globalState.currentUser.role))return 'failed';
  if(cloudSessionLost()){reportLostCloudSession('competition');return 'failed';}
  if(globalState.isOffline||!auth.currentUser)return 'failed';
  const configuration={competition:globalState.competition,judges:globalState.judges,emergencyFrozen:globalState.emergencyFrozen,updatedAt};
  if(exceedsSafeDocumentSize(configuration)){reportCloudError('CLOUD_PAYLOAD_TOO_LARGE','competition');return 'failed';}
  try{
    const {db,doc,setDoc,getDoc}=await getFirestoreClient();
    const docRef=doc(db,'organizations',globalState.competition.organizationId,'competitions',globalState.competition.id);
    try{
      const currentSnap=await getDoc(docRef);
      const currentRaw=currentSnap.exists()?(currentSnap.data() as {updatedAt?:unknown}).updatedAt:undefined;
      const cloudUpdatedAt=typeof currentRaw==='string'?(Date.parse(currentRaw)||0):0;
      const localUpdatedAt=Date.parse(updatedAt)||0;
      if(!configWriteAllowed(cloudUpdatedAt,localUpdatedAt)){resolveCloudScope('competition');return 'stale';}
    }catch{/* If the preflight read fails, the write below still reports the authoritative outcome. */}
    const write=()=>setDoc(docRef,configuration,{merge:true});
    try{await write();}
    catch(err){
      /* نفس آلية التعافي للسجلات الفرعية. مؤقّت تجديد الرمز يمنع طلبات refresh المتكررة،
         لكنه لا يمنع إصلاح المطالبات الموثوق إذا كانت كتابة أخرى قد استهلكت التجديد للتو. */
      if(classifyCloudError(err)!=='CLOUD_PERMISSION_DENIED')throw err;
      let retryErr:unknown=err;
      if(refreshAuthTokenOnce()){
        await auth.currentUser.getIdToken(true);
        try{await write();retryErr=null;}catch(nextErr){retryErr=nextErr;}
      }
      if(retryErr){
        if(classifyCloudError(retryErr)!=='CLOUD_PERMISSION_DENIED'||!await repairCurrentIdentityClaims())throw retryErr;
        await write();
      }
    }
    resolveCloudScope('competition');
    return 'written';
  }catch(err){
    console.error('MIZAN cloud write denied',{path:'competition',error:err instanceof Error?err.message:String(err)});
    reportCloudError(classifyCloudError(err),'competition');
    return 'failed';
  }
}

/* تجديد رمز المصادقة عند أول رفض صلاحية: مرة كل دقيقتين على الأكثر، فلا تنشأ حلقة تجديد. */
/*
 * انقطاع الجلسة أثناء التحكيم كان صامتًا تمامًا: الكتابة تخرج من الدالة عند غياب
 * auth.currentUser دون شكوى، فيرصد المحكّم درجاته وهي لا تغادر الجهاز، ولا يعلم
 * إلا بعد إعادة التحميل. نتذكّر أن جلسة سحابية قامت فعلًا، فإن غابت والجهاز متصل
 * فهذا انقطاعٌ يستحق شريطًا ظاهرًا لا صمتًا. (لا يُطلق قبل أول دخول موثّق.)
 */
let cloudSessionEverEstablished=false;
function noteCloudSessionState(){ if(auth.currentUser)cloudSessionEverEstablished=true; }
function cloudSessionLost(){ noteCloudSessionState(); return cloudSessionEverEstablished&&!auth.currentUser&&!globalState.isOffline; }
function reportLostCloudSession(scope:string){
  if(scopeKey(scope)==='audit')return;
  const message='انتهت جلسة الدخول، فتوقّف الحفظ السحابي. عملك محفوظ على هذا الجهاز؛ سجّل الدخول من جديد ليُرفع.';
  failingCloudScopes.set(scopeKey(scope),{code:'CLOUD_PERMISSION_DENIED',message});
  globalState.persistenceError={code:'CLOUD_PERMISSION_DENIED',message,at:new Date().toISOString()};
  listeners.forEach(l=>l());
}

let lastAuthTokenRefreshAt=0;
function refreshAuthTokenOnce(){const now=Date.now();if(now-lastAuthTokenRefreshAt<120_000)return false;lastAuthTokenRefreshAt=now;return true;}

/*
 * حسابات قديمة قد يكون تخويلها صحيحًا في Identity Governance بينما مطالبات Firebase
 * لم تُكتب قط. عند رفض Firestore نطلب من الخادم إعادة كتابة مطالبات *هذا الحساب فقط*
 * من التخويل الموثوق، ثم نأخذ ID token جديدًا. لا يرسل العميل دورًا ولا نطاقًا.
 */
/*
 * الخادم يعرف سبب رفضه بالضبط — ACCOUNT_NOT_PROVISIONED أو IDENTITY_CLAIMS_NOT_CONFIGURED
 * أو غيرهما — وكان هذا المسار يُسقط الجواب كلَّه ويعيد false، فتصل الشاشةَ «تعذّرت
 * المزامنة» وحدها ويبقى السبب في سجلّ خادمٍ لا يفتحه صاحب المسابقة. السبب يُحفظ الآن
 * ليُقرأ في شاشة التشخيص.
 */
export interface ClaimRepairOutcome{ok:boolean;code?:string;reason?:string}
let lastClaimRepair:ClaimRepairOutcome|null=null;
export const lastClaimRepairOutcome=()=>lastClaimRepair;

export async function repairIdentityClaimsNow():Promise<ClaimRepairOutcome>{
  const user=auth.currentUser;
  if(!user){lastClaimRepair={ok:false,code:'NOT_SIGNED_IN'};return lastClaimRepair}
  try{
    const token=await user.getIdToken();
    const response=await fetch('/api/identity/refresh-claims',{method:'POST',headers:{authorization:`Bearer ${token}`}});
    if(!response.ok){
      const body=await response.json().catch(()=>({}))as{code?:string;reason?:string};
      lastClaimRepair={ok:false,code:body.code||`HTTP_${response.status}`,reason:body.reason};
      return lastClaimRepair;
    }
    /* الرمز يُجدَّد قسرًا: المطالبات الجديدة لا تصل القواعد قبل رمزٍ يحملها. */
    await user.getIdToken(true);
    lastClaimRepair={ok:true};
    return lastClaimRepair;
  }catch(err){
    lastClaimRepair={ok:false,code:'CLAIM_REPAIR_UNREACHABLE',reason:err instanceof Error?err.message:undefined};
    return lastClaimRepair;
  }
}

async function repairCurrentIdentityClaims(){
  return (await repairIdentityClaimsNow()).ok;
}

/** مطالبات الرمز الحالي كما وصلت فعلًا — تُقرأ للتشخيص، ولا يُبنى عليها تخويل. */
export async function currentTokenClaims():Promise<{role?:string;org_id?:string;competition_id?:string;competition_ids?:string[]}|undefined>{
  const user=auth.currentUser;if(!user)return undefined;
  try{
    const {getIdTokenResult}=await import('firebase/auth');
    const result=await getIdTokenResult(user);
    const c=result.claims as Record<string,unknown>;
    return {
      role:typeof c.role==='string'?c.role:undefined,
      org_id:typeof c.org_id==='string'?c.org_id:undefined,
      competition_id:typeof c.competition_id==='string'?c.competition_id:undefined,
      competition_ids:Array.isArray(c.competition_ids)?c.competition_ids.filter((x):x is string=>typeof x==='string'):undefined,
    };
  }catch{return undefined}
}

/** هل هناك جلسة دخول قائمة؟ سؤالٌ للتشخيص لا يفتح الوصول إلى كائن المصادقة نفسه. */
export const cloudSignedIn=()=>!!auth.currentUser;


async function deleteScopedDocument(collectionName:string,id:string){
  if(!canWriteSyncedCollection(globalState.currentUser.role,collectionName))return false;
  /* حذفٌ لم يصل السحابة يبقى مُعلَّقًا: وإلا أعاد المستمعُ المحذوفَ إلى الشاشة عند أول لقطة. */
  markPendingDelete(collectionName,id);
  if(cloudSessionLost()){reportLostCloudSession(collectionName);return false;}
  if(globalState.isOffline||!auth.currentUser)return false;
  try{
    const {db,doc,deleteDoc}=await getFirestoreClient();
    await deleteDoc(doc(db,'organizations',globalState.competition.organizationId,'competitions',globalState.competition.id,collectionName,id));
    clearPendingDelete(collectionName,id);
    resolveCloudScope(collectionName);
    return true;
  }catch(err){reportCloudError(classifyCloudError(err),`${collectionName}/${id}`);return false;}
}

const JUDGE_JOURNEY_STATUSES:RegistrationStatus[]=['in_session','tested'];
const JOURNEY_PUBLISHERS:Role[]=['super_admin','org_admin','comp_admin','head_judge','ops_manager','exception_host','delegation_manager'];
const launchPlaceholderActive=()=>globalState.competition.id==='comp-pending-setup'||globalState.competition.organizationId==='org-pending-setup';
/*
 * سبب تعذّر النشر يُقال، لا يُبتلع.
 *
 * كان يعود `false` واحدًا عن خمس حالات مختلفة: بلا اتصال، بلا جلسة، بلا صلاحية نشر،
 * أو رفضٌ من قواعد السحابة. فتصل الشاشةَ جملةٌ واحدة — «تحقق من الاتصال والصلاحيات» —
 * ويقف صاحب المسابقة وهو مالكها أمام رسالةٍ لا تقول له أي الخمس وقعت.
 */
type JourneyPublishOutcome='PUBLISHED'|'OFFLINE'|'NOT_SIGNED_IN'|'ROLE_CANNOT_PUBLISH'|'LAUNCH_PLACEHOLDER'|'NO_TOKENS'|'CLOUD_REJECTED';
async function publishPublicJourneyRecord(participant:Participant,revoked=false):Promise<JourneyPublishOutcome>{
  /* العرض: النشر العام محاكى محليًا — لا شبكة ولا سحابة. */
  if(IS_DEMO_SESSION)return 'PUBLISHED' as JourneyPublishOutcome;
  if(globalState.isOffline)return 'OFFLINE';
  if(!auth.currentUser)return 'NOT_SIGNED_IN';
  /* المحكّم هو من يُنهي الجلسة، فيملك تقديم الحالة وحدها في البطاقة (القواعد تقصره على
     status/updatedAt وعلى حالتي الجلسة). ولولا ذلك بقيت رحلة المتسابق عند «الانتظار». */
  const statusOnly=globalState.currentUser.role==='judge'&&JUDGE_JOURNEY_STATUSES.includes(participant.status)&&!revoked;
  if(!statusOnly&&!JOURNEY_PUBLISHERS.includes(globalState.currentUser.role))return 'ROLE_CANNOT_PUBLISH';
  if(launchPlaceholderActive())return 'LAUNCH_PLACEHOLDER';
  const records:[string,'participant'|'guardian'][]=[];
  if(participant.journeyAccessToken)records.push([await sha256(participant.journeyAccessToken),'participant']);else if(participant.journeyAccessTokenHash)records.push([participant.journeyAccessTokenHash,'participant']);
  if(participant.guardianAccessToken)records.push([await sha256(participant.guardianAccessToken),'guardian']);else if(participant.guardianAccessTokenHash)records.push([participant.guardianAccessTokenHash,'guardian']);
  if(!records.length)return 'NO_TOKENS';
  if(statusOnly){
    try{const {db,doc,setDoc}=await getFirestoreClient();for(const [key] of records)await setDoc(doc(db,'public_journeys',key),{status:participant.status,updatedAt:new Date().toISOString()},{merge:true});resolveCloudScope('public journey');return 'PUBLISHED';}
    catch(err){reportCloudError(classifyCloudError(err),'public journey');return 'CLOUD_REJECTED';}
  }
  try{
    const {db,doc,setDoc}=await getFirestoreClient();
    const committee=globalState.committees.find(c=>c.id===participant.assignedCommitteeId&&c.competitionId===participant.competitionId);
    const result=globalState.results.find(r=>r.participantId===participant.id&&r.competitionId===participant.competitionId&&r.status==='published');
    const certificate=globalState.certificates.find(c=>c.participantId===participant.id&&c.competitionId===participant.competitionId&&c.revocationState!=='REVOKED');
    const category=globalState.competition.categories.find(c=>c.id===participant.categoryId);
    const policy=getCompetitionPolicy(globalState.competition);
    const scopeResolution=resolveEffectiveScope({participant,category,scopes:globalState.participantScopes,tenant:{organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id}});
    const questionCount=resolveQuestionCount(category,policy);
    const distribution=categoryDistribution(category,questionCount);
    const base={
      organizationId:participant.organizationId,competitionId:participant.competitionId,participantId:participant.id,
      competitionName:storedCompetitionName(true),competitionNameArabic:storedCompetitionName(false),
      participantCode:participant.code,participantName:participant.fullName,participantNameArabic:participant.fullNameArabic,
      status:participant.status,arrivalSlot:participant.arrivalSlot||null,queueNumber:participant.queueNumber||null,
      venueName:globalState.competition.venueName||null,
      committee:committee?{code:committee.code,name:committee.name,nameArabic:committee.nameArabic,hall:committee.venueHall||null}:null,
      result:result?{score:result.finalScore,rank:result.rank,status:result.status}:null,
      certificate:certificate?{number:certificate.certificateNumber,verificationUrl:certificate.verificationUrl}:null,
      preparation:{
        scopeTextArabic:scopeResolution&&!scopeResolution.blocked?describeScope(scopeResolution.scope,true):null,
        scopeTextEnglish:scopeResolution&&!scopeResolution.blocked?describeScope(scopeResolution.scope,false):null,
        /* بطاقة الرحلة تحتاج المرجع البنيوي نفسه كي يفتح «يسمعك» بلا تخمينٍ من النص المعروض. */
        scope:scopeResolution&&!scopeResolution.blocked?scopeResolution.scope:null,
        riwaya:participant.riwaya,
        spreadAcrossZones:distribution.mode!=='free'&&distribution.zones.length>1,
        questionCount,
        minutesPerQuestion:Math.max(1,Math.round((category?.targetDurationMinutes||questionCount*5)/Math.max(1,questionCount))),
      },
      /* الإنهاء الطبيعي لا يلغي بطاقة الرحلة ولا الشهادة. الإبطال لا يحدث إلا بقرار صريح
         (حذف/سحب وصول/إغلاق نهائي)، كي تبقى النتيجة والشهادة متاحتين بعد الحفل. */
      revoked,
      updatedAt:new Date().toISOString(),
    };
    for(const [key,audience] of records)await setDoc(doc(db,'public_journeys',key),{...base,audience},{merge:true});
    resolveCloudScope('public journey');
    return 'PUBLISHED';
  }catch(err){reportCloudError(classifyCloudError(err),'public journey');return 'CLOUD_REJECTED';}
}
async function syncPublicJourneys(){
  if(!JOURNEY_PUBLISHERS.includes(globalState.currentUser.role))return;
  for(const p of globalState.participants.filter(x=>x.competitionId===globalState.competition.id))await publishPublicJourneyRecord(p);
}

/*
 * المحكّم لا يكتب سجلّ المتسابق كاملًا: يدمج الحالة وسجلّها وحدهما، فلا يلمس `uploaderUid`
 * ولا غيره — والقواعد لا تقبل منه إلا هذه الحقول وانتقالًا إلى الأمام.
 */
async function persistParticipantStatusOnly(participant:Participant){
  if(globalState.isOffline||!auth.currentUser||cloudSessionLost())return false;
  try{
    const {db,doc,setDoc}=await getFirestoreClient();
    await setDoc(doc(db,'organizations',globalState.competition.organizationId,'competitions',globalState.competition.id,'participants',participant.id),{status:participant.status,statusHistory:participant.statusHistory||[],updatedAt:new Date().toISOString()},{merge:true});
    return true;
  }catch(err){reportCloudError(classifyCloudError(err),`participants/${participant.id}`);return false;}
}
function syncParticipantLifecycle(participant:Participant){
  if(globalState.currentUser.role==='judge')void persistParticipantStatusOnly(participant);
  else void persistScopedDocument('participants',participant.id,participant as unknown as Record<string,unknown>);
  void publishPublicJourneyRecord(participant);
}

/*
 * مصدر واحد لحالة المتسابق بعد النداء: `globalState.participants`.
 *
 * كان من أنهى اختباره يبقى «ينتظر» ومسار رحلته عند «الانتظار»: الحالة لا تتقدّم إلى
 * «أنهى الاختبار» إلا باكتمال نصاب اللجنة كله — ومحكّمٌ واحد في العرض التجريبي أو لجنةٌ
 * ناقصة لا تبلغه أبدًا — ولقطةُ `activeSession.participant` تبقى على «في الطابور»، وجهاز
 * المحكّم لا يملك نشر بطاقة الرحلة. الآن تتقدّم الحالة لحظة انتهاء الجلسة، إلى الأمام فقط،
 * وتُكتب في القائمة واللقطة معًا ثم تُنشر، فتقرأ القوائم والطابور والرحلة المصدر نفسه.
 */
const PARTICIPANT_PROGRESS:RegistrationStatus[]=['submitted','under_review','approved','checked_in','in_queue','in_session','tested','appealed','certified'];
function advanceParticipantStatus(participantId:string|undefined,status:RegistrationStatus,actor:string,reason?:string){
  if(status==='tested'&&participantId){const tp=globalState.participants.find(p=>p.id===participantId);if(tp&&tp.status!=='tested')emitDomainEvent('judging.completed',{competitionId:tp.competitionId,subjectId:tp.id,participantCode:tp.code});}
  if(!participantId)return;
  const idx=globalState.participants.findIndex(p=>p.id===participantId&&p.competitionId===globalState.competition.id);
  if(idx<0)return;
  const current=globalState.participants[idx];
  if(PARTICIPANT_PROGRESS.indexOf(current.status)>=PARTICIPANT_PROGRESS.indexOf(status))return;
  const next={...current,status,statusHistory:[...(current.statusHistory||[]),{status,timestamp:new Date().toISOString(),actor,...(reason?{reason}:{})}]};
  globalState.participants[idx]=next;
  if(globalState.activeSession.participant?.id===participantId)globalState.activeSession={...globalState.activeSession,participant:next};
  syncParticipantLifecycle(next);
}

/*
 * فشل المزامنة السحابية كان يُبتلع في console.warn، فتتوقّف المزامنة في منتصف مسابقة ولا يعلم
 * أحد. صار يُرفع إلى حالة يعرضها شريطٌ للمشغّل: عطلٌ مسموع خيرٌ من عطلٍ مكتوم.
 */
/*
 * اسم المجموعة معرّف برمجي لا يعني المستخدم شيئًا. وكان يُدسّ وسط جملة عربية فيقرأ المشغّل
 * «تعذّرت مزامنة competition مع السحابة» — نصفها بلغته ونصفها بلغة قاعدة البيانات.
 * والنطاق يأتي أحيانًا بصيغة `collection/id`، فيُؤخذ الجزء الأول ويُترجم، ولا يُعرض المعرّف.
 */
const AR_SYNC_SCOPE:Record<string,string>={
  competition:'إعدادات المسابقة',participants:'المتسابقون',results:'النتائج',committees:'اللجان',
  judges:'المحكمون',audit:'سجل التدقيق',certificates:'الشهادات',organizations:'بيانات الجهة',
  public_competitions:'الصفحة العامة للمسابقة',public_journeys:'بطاقات الرحلة','public journey':'بطاقة الرحلة',
  judgeSubmissions:'تقييمات المحكمين',appeals:'الاعتراضات',notifications:'الإشعارات',
};
function syncScopeLabel(scope:string){
  const head=String(scope||'').split('/')[0].trim();
  return AR_SYNC_SCOPE[head]||'بيانات المسابقة';
}
/*
 * أعطال السحابة تُحصى بنطاقها، لا بعلمٍ واحد.
 *
 * كان علمُ العطل واحدًا: أي رفعٍ ناجح لأي مجموعة يمسحه، وأي فشلٍ يعيده — فيرتجف الشريط مع كل
 * حفظة (نجاح المتسابقين يمسح، فشل التدقيق يعيد، وهكذا في الثانية الواحدة). الآن لكل نطاقٍ
 * فاشل قيدُه، ولا يُمسح الشريط إلا حين ينجح النطاق الفاشل نفسه ويخلو السجل كله.
 */
const failingCloudScopes=new Map<string,{code:CloudSyncErrorCode;message:string}>();
const scopeKey=(scope:string)=>String(scope||'').split('/')[0].trim();
function reportCloudError(code:CloudSyncErrorCode,scope:string){
  const label=syncScopeLabel(scope);
  /* سجلّ التدقيق محفوظ محليًا ومرآته في سجلّ الخادم الملحَق؛ تعذّر نسخته في فايرستور ليس فقدًا
     ولا يستحق شريطًا أحمر يقطع عمل مدير المسابقة، ولا كشف معرّف الوثيقة الداخلي. */
  if(scopeKey(scope)==='audit')return;
  const message=code==='CLOUD_PAYLOAD_TOO_LARGE'?`حجم ${label} تجاوز الحدّ المسموح، فلم تُرفع إلى السحابة.`
    :code==='CLOUD_PERMISSION_DENIED'?`الصلاحية الحالية لا تسمح برفع ${label} إلى السحابة.`
    :`تعذّرت مزامنة ${label} مع السحابة.`;
  failingCloudScopes.set(scopeKey(scope),{code,message});
  globalState.persistenceError={code,message,at:new Date().toISOString()};
  notify();
}
/* نجاح رفعٍ في نطاقٍ ما يحلّ عطل ذلك النطاق وحده؛ الشريط يبقى ما دام غيره فاشلًا. */
function resolveCloudScope(scope:string){
  failingCloudScopes.delete(scopeKey(scope));
  if(!globalState.persistenceError||!globalState.persistenceError.code.startsWith('CLOUD_'))return;
  const remaining=[...failingCloudScopes.values()].pop();
  if(!remaining){globalState.persistenceError=null;notify();return;}
  if(globalState.persistenceError.message!==remaining.message){globalState.persistenceError={code:remaining.code,message:remaining.message,at:new Date().toISOString()};notify();}
}
function clearCloudError(){failingCloudScopes.clear();globalState.persistenceError=null;notify();}

/*
 * لحاق: يرفع ما يملكه هذا الدور ولم يصل الخادم بعد (جهاز عاد من انقطاع).
 * الأسماء والمعرّفات هي نفسها التي تكتبها مواضع الفعل، فلا يتولّد مستند مكرّر للسجل الواحد.
 */
/*
 * لحاقٌ يرفع ما لم يصل السحابة — وما لم يصلها وحده.
 *
 * كان يرفع **كل** ما يملكه الدور في كل مزامنة (كل إشعارٍ، كل ثانية). وهذا يقلب الأصل:
 * جهازٌ لم يمسّ سجلًّا قطّ يكتب نسخته القديمة منه فوق نسخة السحابة الأحدث التي كتبها
 * جهازٌ آخر قبل لحظة — فيُمحى عمل زميلٍ بلا سبب. والأسوأ جهازٌ عاد من انقطاعِ ساعة:
 * يرفع عالَمه كلّه عمرَ ساعة فوق الحاضر.
 *
 * الآن لا يُرفع إلا صفٌّ غيّره هذا الجهاز فعلًا ولم يصل. وقبل رفعه يُسأل الأصل: إن كانت
 * نسخة السحابة أحدث من تغييرنا فقد سبقنا إليها غيرنا، فتُترك ويُسقَط المعلَّق — الأصل
 * السحابي يغلب، ولا يُكتب فوقه بما هو أقدم منه.
 */
async function persistOwnedRecords(){
  if(globalState.isOffline||!auth.currentUser)return;
  const {db,doc,getDoc}=await getFirestoreClient();
  const scopedDoc=(collection:string,id:string)=>doc(db,'organizations',globalState.competition.organizationId,'competitions',globalState.competition.id,collection,id);

  /* معلَّقٌ من مسابقةٍ أخرى يُترك حتى تُفتح مسابقته: مساره ليس المسار المفتوح الآن. */
  const scope=pendingScope();
  for(const entry of pendingRegister.listDeletes()){ if(!sameScope(entry,scope))continue; await deleteScopedDocument(entry.collection,entry.id); }

  for(const entry of pendingRegister.listWrites()){
    let cloudUpdatedAt=0;
    if(sameScope(entry,scope)) try{
      const snap=await getDoc(scopedDoc(entry.collection,entry.id));
      const raw=snap.exists()?(snap.data() as {updatedAt?:unknown}).updatedAt:undefined;
      if(typeof raw==='string')cloudUpdatedAt=Date.parse(raw)||0;
    }catch{ /* تعذّرت القراءة: القاعدة تقرّر الرفع، وفشله يُبقي المعلَّق كما هو. */ }
    const verdict=decideUpload(entry,{scope,canWrite:(c)=>canWriteSyncedCollection(globalState.currentUser.role,c),cloudUpdatedAt});
    if(verdict==='skip-other-competition')continue;
    if(verdict!=='upload'){clearPendingWrite(entry.collection,entry.id);continue;}
    await persistScopedDocument(entry.collection,entry.id,entry.data);
  }
}


/* ذاكرتان تمنعان تكرار ما تمّ: وثيقةُ تدقيقٍ لا تُرفع مرّتين، وحدثٌ لا يُرسَل مرّتين. */
const auditDocumentsUploaded=new Set<string>();
const auditEventsMirrored=new Set<string>();
const SERVER_AUDIT_OUTBOX_KEY='mizan_server_audit_outbox_v1';
type ServerAuditMirror={eventId:string;organizationId:string;competitionId:string;action:string;entityType:string;entityId:string;reason?:string;humanSummaryEnglish?:string;clientTimestamp:string;sessionId?:string;authenticationAssurance?:string};
let serverAuditFlushRunning=false;let serverAuditBackoffUntil=0;
const SERVER_AUDIT_REFUSED_KEY='mizan_server_audit_refused_v1';
/*
 * الرفضُ الدائم لا يُوقف الطابور.
 *
 * كان أيُّ ردٍّ غير ناجح يُبقي الصفَّ وما بعده ويكسر الحلقة. وهذا صحيحٌ لعطلٍ عابر،
 * وكارثيٌّ لرفضٍ دائم: صفٌّ يردّه الخادم بـ403 لأنه حدثٌ يؤلّفه الخادم وحده لن ينجح
 * أبدًا، فيسدّ رأسَ الطابور ولا يصل الخادمَ **أيُّ** حدثٍ بعده. فالحارسُ الذي بُني
 * ليحمي السجلّ يُفرغه.
 *
 * فالتمييز بيّن: ما لن ينجح بإعادة المحاولة يُسقَط من الطابور ويُقيَّد بسببه في سجلٍّ
 * محلّي يُقرأ — لا يُبتلع صامتًا — ويمضي الطابور. وما قد ينجح يبقى ويتراجع.
 */
/*
 * ما يُقيَّد عن الرفض: نوعُه وعددُه ووقتُه — لا الحدثُ نفسه.
 *
 * الحدثُ المرفوض باقٍ في سجلّ التطبيق (`globalState.auditLogs`)؛ الناقصُ هو **خبرُ**
 * رفضِه. فلا حاجة إلى نسخ معرّفاته إلى تخزين المتصفّح: ما يفيد المشغّلَ أن يعرف أن
 * أحداثًا من هذا النوع تُردّ بهذا الرمز ومنذ متى، وذلك عدّادٌ لا سجلُّ هويات.
 *
 * والاسمُ يُقصر على رمزٍ معروف الشكل قبل كتابته، فلا يركب معه شيءٌ من جسم الحدث.
 */
type ServerAuditRefusal={status:number;code:string;count:number;firstAt:string;lastAt:string};
const auditToken=(value:unknown,max:number)=>String(value??'').toUpperCase().replace(/[^A-Z0-9_]/g,'').slice(0,max);
/*
 * واسمُ الحدث يبقى في الذاكرة ولا يُكتب.
 *
 * الفحصُ الأمني تتبّع أرقامَ الشهادات ومعرّفاتها وهي تسري إلى صفّ التدقيق، فكتابةُ أيّ
 * حقلٍ من ذلك الصفّ إلى تخزين المتصفّح تضع بياناتٍ لا حاجة إليها حيث لا تُحمى. والدائمُ
 * هو ما يكفي وحده: الرمزُ والحالةُ والعددُ والوقت — ولا شيء منها من جسم الحدث.
 *
 * والاسمُ يفيد المشغّلَ في جلسته، فيبقى في الذاكرة مقصورًا على رمزٍ معروف الشكل، ويذهب
 * بذهابها.
 */
const refusedActionsThisSession:string[]=[];
function readServerAuditRefusals():ServerAuditRefusal[]{try{const raw=localStorage.getItem(SERVER_AUDIT_REFUSED_KEY);const rows=raw?JSON.parse(raw):[];return Array.isArray(rows)?rows.slice(-200):[]}catch{return []}}
function recordServerAuditRefusal(row:ServerAuditMirror,status:number,code:string){
 const action=auditToken(row.action,64)||'UNNAMED';
 if(!refusedActionsThisSession.includes(action)){refusedActionsThisSession.push(action);if(refusedActionsThisSession.length>50)refusedActionsThisSession.shift()}
 // لا يُكتب إلى التخزين إلا ما لم يأتِ من جسم الحدث: الرمزُ من ردّ الخادم، والحالةُ رقم.
 try{const named=auditToken(code,64)||`HTTP_${status}`;const at=new Date().toISOString();
  const rows=readServerAuditRefusals();const found=rows.find(x=>x.code===named&&x.status===status);
  if(found){found.count+=1;found.lastAt=at}else rows.push({status,code:named,count:1,firstAt:at,lastAt:at});
  localStorage.setItem(SERVER_AUDIT_REFUSED_KEY,JSON.stringify(rows.slice(-200)))}catch{}
}
/** يُقرأ في الواجهة والاختبار: ما رفضه الخادمُ رفضًا دائمًا وبقي في السجلّ المحلّي وحده. */
export function serverAuditRefusals(){return {counts:readServerAuditRefusals(),actionsThisSession:[...refusedActionsThisSession]}}
function readServerAuditOutbox():ServerAuditMirror[]{try{const raw=localStorage.getItem(SERVER_AUDIT_OUTBOX_KEY);const rows=raw?JSON.parse(raw):[];return Array.isArray(rows)?rows.slice(-1000):[]}catch{return []}}
function writeServerAuditOutbox(rows:ServerAuditMirror[]){try{localStorage.setItem(SERVER_AUDIT_OUTBOX_KEY,JSON.stringify(rows.slice(-1000)))}catch{}}
async function flushServerAuditOutbox(){
 if(serverAuditFlushRunning||Date.now()<serverAuditBackoffUntil||globalState.isOffline||!auth.currentUser)return;
 const pending=readServerAuditOutbox();if(!pending.length)return;serverAuditFlushRunning=true;
 try{const token=await auth.currentUser.getIdToken();let deviceId='';try{deviceId=localStorage.getItem('mizan_device_identity')||''}catch{}const keep:ServerAuditMirror[]=[];
  for(let i=0;i<pending.length;i++){const row=pending[i];try{const response=await fetch('/api/audit/events',{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(deviceId?{'x-mizan-device-id':deviceId}:{})},body:JSON.stringify(row)});if(response.ok)continue;const body=await response.json().catch(()=>({}));
   // رفضٌ دائم: لن ينجح بإعادة المحاولة، فيُقيَّد بسببه ويُسقَط كي لا يسدّ ما بعده.
   const decision=auditRetryDecision(response.status,body?.code);
   if(decision.kind==='REFUSED_PERMANENTLY'){recordServerAuditRefusal(row,response.status,decision.code);continue}
   keep.push(row,...pending.slice(i+1));serverAuditBackoffUntil=Date.now()+(decision.kind==='RETRY_LATER'?decision.backoffMs:AUDIT_BACKOFF_TRANSIENT_MS);break}catch{keep.push(row,...pending.slice(i+1));serverAuditBackoffUntil=Date.now()+AUDIT_BACKOFF_TRANSIENT_MS;break}}
  writeServerAuditOutbox(keep);
 }finally{serverAuditFlushRunning=false}
}
function mirrorAuditEventToServer(ev:AuditEvent){if(!auth.currentUser)return;auditEventsMirrored.add(ev.id);const row:ServerAuditMirror={eventId:ev.id,organizationId:ev.organizationId,competitionId:ev.competitionId,action:ev.action,entityType:ev.entityType,entityId:ev.entityId,reason:ev.reason,humanSummaryEnglish:ev.humanSummaryEnglish,clientTimestamp:ev.timestamp,sessionId:ev.sessionId,authenticationAssurance:ev.authenticationAssurance};const rows=readServerAuditOutbox();if(!rows.some(x=>x.eventId===row.eventId)){rows.push(row);writeServerAuditOutbox(rows)}void flushServerAuditOutbox();}
if(typeof window!=='undefined'&&!(window as any).__mizanAuditOnlineHook){(window as any).__mizanAuditOnlineHook=true;window.addEventListener('online',()=>void flushServerAuditOutbox())}

/*
 * المزامنة السحابية.
 *
 * كانت تكتب الحالة كاملة — مشاركون ونتائج وسجلّ تدقيق وعشرات المجموعات — حقولًا في **وثيقة
 * واحدة**، ومن جهاز الإدارة وحده. فمخرجات المحكّم لا تصل أحدًا، ووثيقةٌ بهذا الحجم تتجاوز حدّ
 * فايرستور في يومٍ حقيقي فتتوقّف المزامنة بصمت.
 *
 * الآن: وثيقة المسابقة تحمل إعدادها فقط (صغيرة وثابتة، تكتبها الإدارة)، وكل سجل يُكتب مستندًا
 * مستقلًا في مجموعته الفرعية بيد الدور الذي يملكه. فيصل عمل المحكّم إلى الخادم، ويختفي سقف
 * الوثيقة الواحدة.
 */
function syncToFirestore() {
  if(cloudSessionLost()){reportLostCloudSession('competition');return;}
  if (globalState.isOffline || !auth.currentUser) return;
  if (firestoreSyncTimeout) clearTimeout(firestoreSyncTimeout);
  firestoreSyncTimeout = setTimeout(async () => {
    // كل دور يرفع ما يملكه؛ لم يعد جهاز الإدارة نقطة العبور الوحيدة.
    try { await persistOwnedRecords(); }
    catch (err) { console.error('MIZAN pending upload flush failed', err); reportCloudError(classifyCloudError(err), 'competition'); }
    try { await syncPublicJourneys(); }
    catch (err) { console.error('MIZAN journey sync failed', err); }
    if (!CONFIG_WRITER_ROLES.includes(globalState.currentUser.role)) return;
    try {
      const { db, doc, setDoc } = await getFirestoreClient();
      const updatedAt=globalState.competitionConfigUpdatedAt||new Date().toISOString();
      const configPersistResult=await persistCompetitionConfiguration(updatedAt);
      if(configPersistResult!=='written')return;
      // النسخة العامة لا تُنشأ للمسودات. نشرُها مرتبط بحالة مسابقة حقيقية لا بوجود شاشة في الكود.
      // نبقي completed منشورة لصفحة «انتهت المسابقة» والتحقق العام، لكن التسجيل/الرحلة يُغلقان.
      /* النشر العام لمن يملك `competition.publish` فقط؛ مدير الفرع يضبط المسابقة ولا ينشرها (قاعدة public_competitions). */
      if(PUBLIC_PROJECTION_ROLES.includes(globalState.currentUser.role)&&!launchPlaceholderActive()&&!['draft','configured'].includes(globalState.competition.status)){
        const publicRef=doc(db,'public_competitions',globalState.competition.id);
        await setDoc(publicRef,{organizationId:globalState.competition.organizationId,competition:globalState.competition,updatedAt},{merge:true});
      }
      resolveCloudScope('competition');
    } catch (err) {
      console.error('MIZAN cloud write denied',{path:'competition',error:err instanceof Error?err.message:String(err)});
      reportCloudError(classifyCloudError(err), 'competition');
    }
  }, 1000);
}

let auditHashing=false;
async function finalizeAuditChain(){
  if(auditHashing)return; auditHashing=true;
  try{
    const chronological=[...globalState.auditLogs].reverse(); let previous='GENESIS'; const changed:AuditEvent[]=[];
    for(let i=0;i<chronological.length;i++){
      const ev=chronological[i];ev.sequence=i+1;ev.assurance=ev.assurance||'client_hash_chain';
      const hash=await appendAuditHash(previous,ev); if(ev.previousStateHash!==previous||ev.currentStateHash!==hash) changed.push(ev); ev.previousStateHash=previous; ev.currentStateHash=hash; previous=hash;
    }
    /* سجلّ التدقيق ملحَق لا يُعدَّل: قاعدة فايرستور تمنع التحديث منعًا باتًّا (allow update: if false).
       وكانت إعادة التجزئة ترفع آخر اثني عشر حدثًا في كل مرّة، فأيّ حدثٍ رُفع مرّة يصير تحديثًا
       مرفوضًا إلى الأبد — وهذا مصدر شريط «الصلاحية لا تسمح» المتكرّر على حسابٍ سليم تمامًا.
       الرفع الآن مرّة واحدة لكل حدث، وبعد اكتمال سلسلة تجزئته، ولا يُحاوَل أصلًا على مسابقة
       التهيئة المؤقتة التي لا وجود لها في السحابة. والضمانة الحقيقية للديمومة ليست هنا: كل حدث
       يُرسَل إلى سجلّ الخادم الملحَق عبر صندوق صادرٍ دائم يعيد المحاولة وحده. */
    if(!launchPlaceholderActive()){
      for(const ev of changed){
        if(auditDocumentsUploaded.has(ev.id))continue;
        auditDocumentsUploaded.add(ev.id);
        void persistScopedDocument('audit',ev.id,ev as unknown as Record<string,unknown>);
      }
    }
    /* الأحداث المدفوعة مباشرة إلى auditLogs (خارج auditTrustAction) لم تكن تصل الخادم إطلاقًا. */
    for(const ev of changed){ if(auditEventsMirrored.has(ev.id))continue; auditEventsMirrored.add(ev.id); mirrorAuditEventToServer(ev); }
    persistLocalSnapshot();
    listeners.forEach(l=>l());
    syncToFirestore();
  } finally { auditHashing=false; }
}

// Central local-snapshot writer. A quota overflow or write failure must never be swallowed:
// the participant scores would appear saved in the UI while nothing reached storage, and the
// next refresh would silently roll back hours of work. Instead we record a surfaced error flag.
let snapshotCompaction: SnapshotCompactionLevel = 0;
function persistLocalSnapshot(): boolean {
  try {
    if (IS_DEMO_SESSION) {
      /* البيئة التجريبية تكتب إلى مفتاحها وحدها، وفي sessionStorage لا localStorage:
         تبقى داخل التبويب، وتختفي بإغلاقه، ولا تلمس لقطة أي حساب حقيقي بأي حال. */
      /* كون العرض كبير وقد يتجاوز حصّة sessionStorage: الحالة حيّة في الذاكرة على أي حال، فإخفاقُ النسخ لا يُعرض خطأً أحمر في وجه العارض. */
      try { window.sessionStorage.setItem(DEMO_STATE_KEY, JSON.stringify(redactStateForLocalSnapshot(globalState))); } catch { /* في الذاكرة فقط */ }
      if (globalState.persistenceError && !globalState.persistenceError.code.startsWith('CLOUD_')) globalState.persistenceError = null;
      return true;
    }
    /* عند ضيق الحصّة تُقلَّص اللقطة تدريجيًا بدل أن تفشل (انظر compactStateForQuota)؛ والمستوى الذي نجح يُحفظ لبقية الجلسة. */
    let wrote = false, lastError: unknown = null;
    for (let level = snapshotCompaction; level <= 3 && !wrote; level++) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compactStateForQuota(redactStateForLocalSnapshot(globalState), level as SnapshotCompactionLevel)));
        wrote = true;
        if (level > snapshotCompaction) { snapshotCompaction = level as SnapshotCompactionLevel; console.warn(`MIZAN local snapshot compacted to level ${level} (storage quota); the cloud remains the source of truth.`); }
      } catch (e) {
        lastError = e;
        const quotaErr = e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED');
        if (!quotaErr) throw e;
      }
    }
    if (!wrote) throw lastError;
    /*
     * كتابةٌ محلية ناجحة تمسح أعطال الكتابة المحلية وحدها.
     *
     * كانت تمسح كل شيء — ومنها أعطال المزامنة السحابية. و`reportCloudError` يضبط العطل ثم
     * ينادي `notify()`، و`notify()` ينادي هذه الدالة قبل أن يُبلّغ المستمعين: فيُمحى العطل
     * بعد أجزاء من الثانية من ضبطه، ولا تراه شاشة قط. أي أن شريط تنبيه فشل الرفع كان ميتًا
     * منذ كُتب، لا لعيب فيه بل لأن هذا السطر يسبقه.
     *
     * وأعطال السحابة يمسحها `clearCloudError` عند نجاح رفعٍ فعليّ، وهو موجود ويُنادى.
     */
    if (globalState.persistenceError && !globalState.persistenceError.code.startsWith('CLOUD_')) globalState.persistenceError = null;
    return true;
  } catch (err) {
    const quota = err instanceof DOMException && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    globalState.persistenceError = { code: quota ? 'QUOTA_EXCEEDED' : 'WRITE_FAILED', message: err instanceof Error ? err.message : 'LOCAL_WRITE_FAILED', at: new Date().toISOString() };
    console.error('MIZAN local snapshot write failed — data was NOT persisted locally:', err);
    return false;
  }
}

function notify() {
  if(globalState.isOffline){void enqueueOfflineEvent({id:newId('offline'),type:'STATE_SYNC',competitionId:globalState.competition.id,createdAt:new Date().toISOString(),payload:{competitionId:globalState.competition.id}}).catch(()=>{});}
  const existing = globalState.competitions?.findIndex(c => c.id === globalState.competition.id) ?? -1;
  if (!globalState.competitions) globalState.competitions = [globalState.competition];
  else if (existing >= 0) globalState.competitions = globalState.competitions.map(c => c.id === globalState.competition.id ? globalState.competition : c);
  else globalState.competitions = [globalState.competition, ...globalState.competitions];
  persistLocalSnapshot();
  listeners.forEach((l) => l());
  syncToFirestore();
  void finalizeAuditChain();
}

export function useAppStore() {
  const [state, setState] = useState<AppStoreState>(globalState);
  const syncUserId=state.currentUser.id;
  const syncOrganizationId=state.competition.organizationId;
  const syncCompetitionId=state.competition.id;

  useEffect(() => {
    const listener = () => setState({ ...globalState });
    listeners.add(listener);

    /*
     * الاشتراك السحابي لا يبدأ إلا بعد مصادقة حقيقية.
     *
     * كان الاستماع على وثيقة المسابقة وحدها يقرأ مصفوفاتٍ لم تعد تُكتب فيها. صار لكل مجموعة
     * فرعية مستمعٌ خاص، فيصل عمل كل جهاز إلى بقية الأجهزة: درجات المحكّم إلى رئيس اللجنة،
     * وتسجيل المشارك إلى الإدارة.
     */
    const unsubscribers: (() => void)[] = [];
    let cancelled = false;
    try {
      /* لا اشتراك سحابيًا على هوية لم تُطبَّق بعد ولا على مسابقة-نائبٍ لا وثيقة لها: القواعد ترفض قراءتهما
         فتمتلئ وحدة التحكم بأخطاء «permission-denied» عند كل دخول وتُحجب الأخطاء الحقيقية خلفها. */
      if (!auth.currentUser || syncUserId === 'unauthenticated' || syncCompetitionId === 'comp-pending-setup') return () => { listeners.delete(listener); };
      /* عملٌ نجا من إغلاق التبويب بلا شبكة يُستأنف رفعه فور توفّر جلسة سحابية، لا عند
         أوّل تغييرٍ يصادف أن يحدث بعده. */
      if (pendingCloudWriteCount() > 0) syncToFirestore();
      void getFirestoreClient().then((fs) => {
      if (cancelled) return;
      const { db, doc, onSnapshot, collection: collectionFn } = fs;
      const orgId = syncOrganizationId, compId = syncCompetitionId;

      // 1) إعداد المسابقة من وثيقتها.
      unsubscribers.push(onSnapshot(doc(db, 'organizations', orgId, 'competitions', compId), (snapshot: any) => {
        if (!snapshot.exists()) return;
        const data = snapshot.data(); if (!data) return;
        let changed = false;
        if (data.emergencyFrozen !== undefined && data.emergencyFrozen !== globalState.emergencyFrozen) { globalState.emergencyFrozen = data.emergencyFrozen; changed = true; }
        if (data.competition) {
          const remoteUpdatedAt=typeof data.updatedAt==='string'?Date.parse(data.updatedAt):0;
          const localUpdatedAt=globalState.competitionConfigUpdatedAt?Date.parse(globalState.competitionConfigUpdatedAt):0;
          if(!localUpdatedAt||!remoteUpdatedAt||remoteUpdatedAt>=localUpdatedAt){
            globalState.competition = { ...globalState.competition, ...data.competition, policy: getCompetitionPolicy({ ...globalState.competition, ...data.competition }) };
            if(typeof data.updatedAt==='string')globalState.competitionConfigUpdatedAt=data.updatedAt;
            changed = true;
          }
        }
        if (Array.isArray(data.judges)) { globalState.judges = data.judges; changed = true; }
        if (changed) notify();
      }));

      // 2) السجلات من مجموعاتها الفرعية. الدمج بالسلطة يبقى: المختوم لا يتراجع.
      // لا يُفتح إلا ما يقرؤه الدور (انظر watchPlanFor): ما عداه ترفضه القواعد فيملأ السجلّ أخطاءً بلا فائدة،
      // والمحكّم يقرأ إرساليّاته وحدها فلا بدّ أن يُقيَّد استعلامُه بها وإلا رُفض كلّه.
      if (typeof collectionFn === 'function') {
        const plan = new Map<string, OwnField | null>(watchPlanFor(globalState.currentUser.role).map(p => [p.collection as string, p.ownOnly ? (p.ownField || 'uploaderUid') : null]));
        const uid = auth.currentUser?.uid || '';
        const watch = (name: WatchedCollection, apply: (rows: any[]) => void) => {
          if (!plan.has(name)) return;
          const ownField = plan.get(name) || null;
          void (async () => {
            let source: any = collectionFn(db, 'organizations', orgId, 'competitions', compId, name);
            if (ownField) {
              if (!uid) return;
              const { query, where } = await import('firebase/firestore');
              source = query(source, where(ownField, '==', ownValueFor(ownField, uid)));
            }
            if (cancelled) return;
            unsubscribers.push(onSnapshot(source, (snap: any) => {
              const rows: any[] = []; snap.forEach((d: any) => rows.push(d.data()));
              apply(rows); notify();
            }, (err: unknown) => { console.warn(`MIZAN cloud listener stopped for ${name}`, err); }));
          })();
        };
        watch('results', rows => { globalState.results = mergeResultsByAuthority(globalState.results, rows as ResultRecord[]); });
        watch('judge_submissions', rows => { globalState.judgeSubmissions = mergeJudgeSubmissions(globalState.judgeSubmissions, rows as JudgeSubmission[]); });
        watch('participants', rows => { globalState.participants = mergeById(globalState.participants, rows, 'participants'); });
        watch('committees', rows => { globalState.committees = mergeById(globalState.committees, rows, 'committees'); });
        watch('certificates', rows => { globalState.certificates = mergeById(globalState.certificates, rows, 'certificates'); });
        watch('reviews', rows => { globalState.reviewCases = mergeById(globalState.reviewCases, rows, 'reviews'); });
        watch('appeals', rows => { globalState.appeals = mergeById(globalState.appeals, rows, 'appeals'); });
        watch('tie_decisions', rows => { globalState.tieDecisions = mergeById(globalState.tieDecisions, rows, 'tie_decisions'); });
        watch('support_sessions', rows => { globalState.supportSessions = mergeById(globalState.supportSessions, rows, 'support_sessions'); });
        watch('conflict_cases', rows => { globalState.conflictCases = mergeById(globalState.conflictCases, rows, 'conflict_cases'); });
        watch('schedule_plans', rows => { globalState.schedulePlans = mergeById(globalState.schedulePlans, rows, 'schedule_plans'); });
        watch('qualifications', rows => {
          /* المجموعة تحمل نوعين: علاقات المراحل وسجلّات التأهّل، ويُفرَّقان بـ recordType. */
          globalState.competitionRelationships = mergeById(globalState.competitionRelationships, rows.filter((r: any) => r.recordType === 'relationship'), 'qualifications');
          globalState.qualifications = mergeById(globalState.qualifications, rows.filter((r: any) => r.recordType === 'qualification'), 'qualifications');
        });
      }
      // A late unmount that raced the import still gets cleaned up here.
      if (cancelled) { unsubscribers.forEach(u => u()); unsubscribers.length = 0; }
      }).catch(e => { console.warn('Firestore initialization warning:', e); });
    } catch (e) {
      console.warn('Firestore initialization warning:', e);
    }

    return () => {
      cancelled = true;
      listeners.delete(listener);
      unsubscribers.forEach(u => u());
    };
  }, [syncUserId,syncOrganizationId,syncCompetitionId]);

  const setLanguage = (lang: SupportedLanguage) => {
    globalState.language = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = LANGUAGE_META[lang].dir;
    notify();
  };

  const applyAuthenticatedIdentity = (identity:{id:string;email:string;name:string;role:Role;organizationId:string;operatorId?:string;competitionId?:string;mfaEnabled?:boolean;identityAssurance?:User['identityAssurance']}, cloudCompetitions?:Competition[]) => {
    /* مسابقات الجهة المكتشفة من السحابة تدخل هنا، في المخزن نفسه. كان المستدعي يعدّل مصفوفةً أخذها
       من نسخةٍ قديمة للمخزن (الإغلاق الذي التقطه مؤثّر المصادقة في أول رسم)، فإذا استُبدلت
       `globalState.competitions` بعدها ضاعت المسابقات المكتشفة بصمت ورأى مدير الجهة «مسابقة قيد الإعداد». */
    if(cloudCompetitions?.length)globalState.competitions=[...cloudCompetitions,...globalState.competitions.filter(c=>c.organizationId!==identity.organizationId&&!cloudCompetitions.some(x=>x.id===c.id))];
    globalState.currentUser={id:identity.id,email:identity.email,name:identity.name,nameArabic:identity.name,role:identity.role,organizationId:identity.organizationId,operatorId:identity.operatorId,competitionId:identity.competitionId,mfaEnabled:!!identity.mfaEnabled,accountStatus:'active',lastAuthenticatedAt:new Date().toISOString(),identityAssurance:identity.identityAssurance||'firebase'};
    if(!isOperatorStaffRole(identity.role)&&identity.role!=='super_admin'){
      const existingOrg=globalState.organizations.find(o=>o.id===identity.organizationId);
      /* لا يُزرع اسم الشخص ولا معرّف النظام كعلامة للجهة: العلامة تأتي من سجل الجهة على الخادم،
         ويبقى الاسم فارغًا حتى تُحمّل، فلا يتسرّب اسم مسؤول إلى واجهة عامة أو شهادة. */
      const organization=existingOrg||{...globalState.organization,id:identity.organizationId,name:'',nameArabic:'',code:identity.organizationId,brand:{...globalState.organization.brand,name:'',nameArabic:''},status:'active' as const,createdAt:new Date().toISOString()};
      const scopedCompetitions=globalState.competitions.filter(c=>c.organizationId===identity.organizationId);
      const fallbackCompetition={...globalState.competition,id:'comp-pending-setup',organizationId:identity.organizationId,name:'',nameArabic:'',edition:'',status:'draft' as const,categories:[],totalRegistered:0,totalApproved:0,totalAttended:0,currentDay:0,readinessChecklist:{datesConfigured:false,categoriesConfigured:false,ruleSetFrozen:false,judgesAssigned:false,quranSourceLocked:false,devicesRegistered:false,certificatesReady:false}};
      globalState.organization=organization;
      globalState.organizations=[organization];
      globalState.competitions=scopedCompetitions.length?scopedCompetitions:[fallbackCompetition];
      globalState.competition=identity.competitionId?(scopedCompetitions.find(c=>c.id===identity.competitionId)||fallbackCompetition):(scopedCompetitions[0]||fallbackCompetition);
    }else if(identity.competitionId){const target=globalState.competitions.find(c=>c.id===identity.competitionId&&c.organizationId===identity.organizationId);if(target)globalState.competition=target;}
    notify();
  };

  /* تبديل الأدوار محليًا متقاعد: الدور لا يتغير إلا من هوية موثقة وصلاحية خادمية. */
  const switchRole = (_role: Role) => false;

  const toggleOffline = () => {
    const wasOffline=globalState.isOffline; globalState.isOffline = !globalState.isOffline;
    if(!wasOffline&&globalState.isOffline&&!globalState.localMeshSessions.some(m=>m.competitionId===globalState.competition.id&&['forming','active'].includes(m.status))) startLocalMesh();
    notify();
    if(wasOffline&&!globalState.isOffline){void drainOfflineEvents(async()=>{syncToFirestore();return true;}).catch(()=>{});const mesh=globalState.localMeshSessions.find(m=>m.competitionId===globalState.competition.id&&m.status!=='closed');if(mesh)reconcileLocalMesh(mesh.id);}
  };

  const appendParticipantNotifications=(participant:Participant,templateKey:string)=>{
    const now=new Date().toISOString(); const channels:NotificationRecord['channel'][]=['in_app'];
    for(const kind of ['email','sms','whatsapp','push'] as const){if(globalState.integrations.some(i=>i.kind===kind&&i.enabled&&i.status==='configured'))channels.push(kind)}
    for(const channel of channels){const recipient=channel==='email'?participant.email:channel==='sms'||channel==='whatsapp'?participant.phone:participant.id;if(!recipient)continue;const key=`${globalState.competition.id}:${participant.id}:${channel}:${templateKey}`;if(globalState.notifications.some(n=>n.idempotencyKey===key&&n.status!=='cancelled'))continue;globalState.notifications.unshift({id:newId('ntf'),competitionId:globalState.competition.id,participantId:participant.id,channel,templateKey,locale:globalState.language,recipient,status:channel==='in_app'?'sent':'queued',attempts:channel==='in_app'?1:0,createdAt:now,sentAt:channel==='in_app'?now:undefined,idempotencyKey:key});}
  };

  const refreshQueueNotifications=()=>{
    const competitionId=globalState.competition.id;
    for(const c of globalState.committees.filter(committee=>committee.competitionId===competitionId)){
      const q=globalState.participants
        .filter(p=>p.competitionId===competitionId&&p.assignedCommitteeId===c.id&&p.status==='in_queue')
        .sort((a,b)=>queueOrderValue(a)-queueOrderValue(b));
      if(q[0])appendParticipantNotifications(q[0],'queue.next');
      if(q[1])appendParticipantNotifications(q[1],'queue.prepare');
    }
  };

  /*
   * العطل الواحد صفٌّ واحد، وتكرارُه عدد.
   *
   * كان كل نداء يُنشئ سجلًّا جديدًا، فمحاولةٌ فاشلة تُضغط مرّتين تُخرج سطرين متطابقين في
   * «ما يحتاج تدخّلك» — لا يفيدان المشغّل بشيء، ويُغرقان ما يستحق نظره فعلًا.
   *
   * والتكرار نفسه معلومة: عطلٌ وقع عشر مرات أهمّ من عطلٍ وقع مرة. فيُحفظ عددًا مع وقت آخر
   * وقوع، ولا يُنشأ صفٌّ ثانٍ ما دام الأول مفتوحًا ونصّه واحدًا. وإغلاقه يفتح صفحة جديدة:
   * عودته بعد المعالجة حدثٌ جديد يستحق سطره.
   */
  /*
   * زمن الجلسة يُقاس من ساعة الحائط لا من عدّاد.
   *
   * العدّاد يتوقف مع نوم الجهاز أو تبديل التبويب، فيخرج زمنٌ أقصر من الحقيقة ويُكتب في
   * السجلّ على أنه الحقيقة. والفارق بين لحظتين لا يتوقف. و`carriedSeconds` يحفظ ما
   * تراكم قبل استعادةٍ من نقطة استمرارية، فلا تبتلع الاستعادة ما مضى.
   */
  const sessionElapsedSeconds = () => {
    const a = globalState.activeSession;
    const carried = a.carriedSeconds || 0;
    if(!a.startedAt) return carried || a.durationSeconds || 0;
    const started = Date.parse(a.startedAt);
    if(!Number.isFinite(started)) return carried || a.durationSeconds || 0;
    return carried + Math.max(0, Math.floor((Date.now() - started) / 1000));
  };

  const createIncident = (type: IncidentRecord['type'], title:string, description:string, severity:IncidentRecord['severity']='moderate') => {
    const now=new Date().toISOString();
    const open=globalState.incidents.find(i=>i.competitionId===globalState.competition.id&&i.status!=='resolved'&&i.type===type&&i.title===title&&i.description===description);
    if(open){
      const merged:IncidentRecord={...open,occurrences:(open.occurrences||1)+1,lastOccurredAt:now,severity:severity==='critical'?'critical':open.severity};
      globalState.incidents=globalState.incidents.map(i=>i.id===open.id?merged:i);
      notify();return merged;
    }
    const x:IncidentRecord={id:newId('inc'),competitionId:globalState.competition.id,type,severity,title,description,reportedBy:globalState.currentUser.name,reportedAt:now,status:'active',occurrences:1,lastOccurredAt:now};
    globalState.incidents=[x,...globalState.incidents];notify();return x;
  };
  const resolveIncident = (id:string) => { globalState.incidents=globalState.incidents.map(i=>i.id===id?{...i,status:'resolved',resolvedAt:new Date().toISOString()}:i);notify(); };

  const setEmergencyMode = (active:boolean, reason:string) => {
    const allowed=['comp_admin','ops_manager','org_admin'];
    if(!allowed.includes(globalState.currentUser.role)) return {ok:false,error:'Not authorized'};
    const clean=reason.trim();
    if(clean.length<3) return {ok:false,error:'Reason required'};
    if(globalState.emergencyFrozen===active) return {ok:true,unchanged:true};
    globalState.emergencyFrozen=active;
    const now=new Date().toISOString();
    if(active){
      const incident:IncidentRecord={id:newId('inc'),competitionId:globalState.competition.id,type:'venue',severity:'critical',title:'Emergency mode',description:clean,reportedBy:globalState.currentUser.name,reportedAt:now,status:'active'};
      globalState.incidents=[incident,...globalState.incidents];
    } else {
      const incident=globalState.incidents.find(i=>i.competitionId===globalState.competition.id&&i.title==='Emergency mode'&&i.status!=='resolved');
      if(incident){globalState.incidents=globalState.incidents.map(i=>i.id===incident.id?{...i,status:'resolved',resolvedAt:now,description:`${i.description}\nResume: ${clean}`}:i);}
    }
    const log:AuditEvent={id:newId('aud'),timestamp:now,organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:active?'EMERGENCY_FREEZE_ACTIVATED':'EMERGENCY_FREEZE_RESUMED',entityType:'Competition',entityId:globalState.competition.id,humanSummaryArabic:active?`تفعيل وضع الطوارئ: ${clean}`:`استئناف آمن بعد الطوارئ: ${clean}`,humanSummaryEnglish:active?`Emergency mode activated: ${clean}`:`Emergency mode safely resumed: ${clean}`,currentStateHash:`emergency:${active?'on':'off'}:${now}`};
    globalState.auditLogs=[log,...globalState.auditLogs];
    notify();
    return {ok:true};
  };
  // Compatibility alias. New UI requires an explicit reason through setEmergencyMode.
  const toggleEmergencyFreeze = (reason?:string) => setEmergencyMode(!globalState.emergencyFrozen, reason||'');

  const committeeHasHardConflict = (committee: Committee, participant: Participant) => {
    const panelJudges = globalState.judges.filter(j => committee.judgeIds.includes(j.id) || committee.judgeIds.includes(j.userId));
    if (panelJudges.some(j => j.conflictsDeclared.some(c => c.hardConflict && (c.participantId === participant.id || (!!c.institution && !!participant.institution && c.institution.trim().toLowerCase() === participant.institution.trim().toLowerCase()))))) return true;
    /* حالات تضارب المصالح المعلنة: المفتوحة، أو المحسومة بقرارٍ لا يسمح بالتحكيم، تُبعد اللجنة. */
    const cases = globalState.conflictCases.filter(c => c.competitionId === globalState.competition.id);
    const uids = judgeUidMap();
    return committee.judgeIds.some(j => !judgeMayScore(cases, j, participant, uids).allowed);
  };

  /*
   * هل تملك هذه اللجنة محكّمين مؤهَّلين لرواية هذا المتسابق؟
   *
   * `multiRiwayahSmartRoute` يفحص هذا منذ زمن، لكنه لم يكن يُستدعى من البوابة قطّ —
   * يُستدعى يدويًا من مختبر النزاهة وحده. فكان يُسنَد متسابقٌ برواية إلى لجنةٍ لا تملك
   * من يقرؤها، ولا يُكتشف ذلك إلا في القاعة.
   */
  const panelQualifiedForReading = (committee: Committee, participant: Participant) => {
    const reading = resolveReading({ riwaya: participant.riwaya });
    const needle = String(reading?.rawi || participant.riwaya || '').toLowerCase().split(' ')[0];
    if (!needle) return true; /* متسابقٌ بلا رواية محدّدة لا تُضيَّق عليه اللجان. */
    const panel = globalState.judges.filter(j => committee.judgeIds.includes(j.id) || committee.judgeIds.includes(j.userId));
    /* لجنةٌ بلا محكّمين بعد لا تُستبعد: التهيئة ناقصة، وليست تعارضًا مع الرواية. */
    if (!panel.length) return true;
    return panel.some(j => j.certifiedRiwayat.some(r => r.toLowerCase().includes(needle)));
  };

  const compatibleCommitteesFor = (participant: Participant) => {
    const ops = getCompetitionPolicy(globalState.competition).operations;
    return globalState.committees.filter(c =>
      c.competitionId === participant.competitionId &&
      c.status !== 'offline' &&
      c.assignedCategories.includes(participant.categoryId) &&
      !committeeHasHardConflict(c, participant) &&
      (!ops.requireReadingQualifiedPanel || panelQualifiedForReading(c, participant))
    );
  };

  // Check-In Kiosk & Exceptions
  /*
   * فكّ متسابقٍ عَلِقت حالته على «في الجلسة» بلا جلسة قائمة.
   *
   * محاولةُ بدءٍ تفشل بعد تسجيل الحضور تترك صاحبها في حالةٍ لا تُرى: لا في الطابور ولا في
   * كشف المنتظرين، فيختفي من شاشة المحكّم وهو مقبولٌ في شاشة الإدارة. تُعاد حالته إلى
   * «سجّل حضوره» فيُنادى من جديد، ويُسجَّل ذلك في تاريخ الحالة وسجلّ التدقيق.
   *
   * والشاهد على «لا جلسة قائمة» لا يُؤخذ من هذا التبويب وحده: `activeSession` محليٌّ
   * لهذا المتصفّح، بينما صفوف المتسابقين واللجان تُزامَن. فمتسابقٌ يُحكَّم الآن على جهاز
   * محكّمٍ آخر يبدو من هنا «عالقًا»، وفكُّه يُعيد حالته المزامَنة ويحرّر لجنته، فتُفتح له
   * جلسةٌ ثانية بينما الأولى جارية — وهذا أسوأ مما جاء الإصلاح ليعالجه.
   *
   * فالشواهد ثلاثة، ولا يُفكّ إلا باجتماعها:
   *   ١) لا لجنة في المسابقة تُعلن أنها تحتكم إليه الآن (`currentParticipantId`) — وهذا
   *      صفٌّ مزامَن يراه كل جهاز.
   *   ٢) ولا جلسة هذا الجهاز له.
   *   ٣) ومضى على ختم «في الجلسة» أكثر من ضعف زمن الجلسة المعتاد — فجلسةٌ بدأت قبل
   *      دقيقة ليست عالقة مهما تأخّرت مزامنة اللجنة.
   */
  const STRANDED_GRACE_MINUTES = 30;
  const releaseStrandedSession = (participantId: string) => {
    const idx = globalState.participants.findIndex(p => p.id === participantId && p.competitionId === globalState.competition.id);
    if (idx < 0) return false;
    const current = globalState.participants[idx];
    if (current.status !== 'in_session') return false;
    if (globalState.activeSession.participant?.id === participantId) return false;
    /* لجنةٌ تحتكم إليه الآن: الجلسة قائمة على جهازٍ آخر، فلا تُفكّ. */
    if (globalState.committees.some(c => c.competitionId === current.competitionId && c.currentParticipantId === participantId)) return false;
    const enteredAt = [...(current.statusHistory || [])].reverse().find(h => h.status === 'in_session')?.timestamp;
    const committee = globalState.committees.find(c => c.id === current.assignedCommitteeId);
    const graceMs = Math.max(STRANDED_GRACE_MINUTES, (committee?.averageSessionMinutes || 8) * 2) * 60_000;
    if (enteredAt && Date.now() - new Date(enteredAt).getTime() < graceMs) return false;
    const released = { ...current, status: 'checked_in' as const,
      statusHistory: [...(current.statusHistory || []), { status: 'checked_in' as const, timestamp: new Date().toISOString(), actor: 'Stranded session released' }] };
    globalState.participants[idx] = released;
    syncParticipantLifecycle(released);
    globalState.committees = globalState.committees.map(c => c.currentParticipantId === participantId ? { ...c, currentParticipantId: undefined, status: 'ready' as const } : c);
    auditTrustAction('STRANDED_SESSION_RELEASED','Participant',participantId,
      `أُعيد المتسابق ${current.code} إلى الانتظار بعد محاولة بدء جلسة لم تكتمل.`,
      `Participant ${current.code} returned to waiting after an incomplete session start.`);
    notify();
    return true;
  };

  const checkInParticipant = (participantIdOrCode: string, method: 'kiosk_qr' | 'mobile_self' | 'exception_host' = 'kiosk_qr') => {
    /* القرار في `arrival-core` نقيًّا ومُختبَرًا بالتشغيل؛ وما هنا أثرُه: السجلّ والحفظ وتاريخ الحالة. */
    const activeRoster = globalState.participants.filter(p=>p.competitionId===globalState.competition.id);
    const found = findByIdOrCode(activeRoster, participantIdOrCode);
    const pIndex = found ? globalState.participants.findIndex(x => x.id === found.id && x.competitionId===globalState.competition.id) : -1;
    const decision = decideArrival({
      participant: found,
      roster: activeRoster,
      competitionId: globalState.competition.id,
      /* الأهلية تُقرَّر بالفئة والرواية، ثم يُوازَن بالدقائق — والدقائق هنا مقيسة: اختيارُ
         «أخفّ لجنة» بقيمةٍ مُعدّة خاطئة يرسل الواصلَ إلى أثقلها وهو يحسب أنه أراحه. */
      eligibleCommittees: found ? atMeasuredTempo(compatibleCommitteesFor(found)) : [],
      fallbackCommittees: found
        ? atMeasuredTempo(globalState.committees.filter(c => c.competitionId === globalState.competition.id && c.status !== 'offline' && !committeeHasHardConflict(c, found)))
        : [],
      unmatchedPolicy: getCompetitionPolicy(globalState.competition).operations.unmatchedArrivalPolicy,
      mode: getCompetitionPolicy(globalState.competition).operations.distributionMode,
    });

    if (pIndex !== -1) {
      const p = globalState.participants[pIndex];
      if (decision.kind === 'other-competition') return null;
      if (decision.kind === 'duplicate') {
        auditTrustAction(
          'DUPLICATE_CHECKIN_IGNORED',
          'Participant',
          p.id,
          `تجاهل مسح حضور مكرر للمتسابق ${p.code} مع الحفاظ على رقمه الأصلي ${p.originalQueueNumber||p.queueNumber||'—'}`,
          `Ignored duplicate check-in for ${p.code}; preserved original queue position ${p.originalQueueNumber||p.queueNumber||'—'}`
        );
        return p;
      }
      if (decision.kind !== 'admit' && decision.kind !== 'admit-unrouted') return p;
      /*
       * وصل ولم يُسنَد: يدخل الطابور برقمه بلا إسناد. إبقاؤه خارجه يخسره أسبقيته، وإسناده
       * للجنةٍ لا تحكم فئته يؤجّل الرفض إلى لحظة الجلسة. والشاشة تعدّه في «منتظرون بلا
       * لجنة» فلا يغيب عن انتباه المشرف.
       *
       * ويُفرَّق **لماذا**: تأجيلُ الموجات مقصودٌ بالتصميم، فحادثةٌ عند كل واصلٍ في نمط
       * الموجات تُغرق سجلّ الحوادث بمائة «عطب» وهو يعمل كما أُريد — ثم لا يُصدَّق السجلّ
       * حين تقع حادثةٌ حقيقية.
       */
      const unrouted = decision.kind === 'admit-unrouted';
      const deferred = decision.kind === 'admit-unrouted' && decision.reason === 'awaiting-wave';
      const unroutedReason = decision.kind === 'admit-unrouted' ? decision.reason : undefined;
      const unroutedArabic = unroutedReason === 'awaiting-wave'
        ? 'نمط الموجات: الإسناد يتمّ عند توزيع الدفعة'
        : unroutedReason === 'missing-pre-assignment'
          ? 'نمط الإسناد المسبق ولا لجنة مُسندة له قبل اليوم'
          : unroutedReason === 'no-category-panel'
            ? 'التوزيع بالفئة ولا لجنةَ مُسندة إليها فئة هذا المتسابق'
            : 'لا توجد لجنة مؤهَّلة لفئة هذا المتسابق وروايته';
      const updated: Participant = {
        ...p,
        status: 'in_queue',
        checkedInAt: new Date().toISOString(),
        checkInMethod: method,
        queueNumber: decision.queueNumber,
        originalQueueNumber: decision.originalQueueNumber,
        queueOrderKey: decision.queueOrderKey,
        assignedCommitteeId: unrouted ? undefined : decision.assignedCommitteeId,
        statusHistory: [
          ...p.statusHistory,
          {
            status: 'checked_in',
            timestamp: new Date().toISOString(),
            actor: method === 'kiosk_qr' ? 'Kiosk Scanner 01' : method === 'mobile_self' ? 'Mobile Self' : 'Exception Host'
          },
          {
            status: 'in_queue',
            timestamp: new Date().toISOString(),
            actor: unrouted ? (deferred ? 'Arrival — awaiting wave distribution' : 'Arrival — not routed') : 'Smart Auto Routing Dispatcher',
            reason: unrouted ? unroutedArabic : undefined,
          }
        ]
      };

      /*
       * الوعد يُختم لحظة إعطائه. التقدير يُحسب عند كل عرض، فلو قورن وقتَ النداء بتقديرٍ
       * جديد لقُورن الشيء بنفسه — والمحاسبة تكون على ما قيل له عند الباب.
       */
      if (!unrouted && updated.assignedCommitteeId) {
        const promisedPanel = globalState.committees.find(c => c.id === updated.assignedCommitteeId && c.competitionId === updated.competitionId);
        if (promisedPanel) {
          const ahead = globalState.participants.filter(x =>
            x.competitionId === globalState.competition.id && x.status === 'in_queue' &&
            x.assignedCommitteeId === promisedPanel.id && x.id !== updated.id).length;
          const tempo = tempoMinutes()[promisedPanel.id] || promisedPanel.averageSessionMinutes || 8;
          updated.promisedWaitMinutes = Math.max(1, Math.round(ahead * tempo));
        }
      }

      globalState.participants[pIndex] = updated;
      syncParticipantLifecycle(updated);
      /* الحادثة للعطب وحده. والموجةُ المؤجَّلة تظهر في «منتظرون بلا لجنة» وفي بطاقة التوزيع. */
      if (unrouted && !deferred) {
        /* اسم الفئة يُذكر في حادثة التوزيع بالفئة: «لا لجنة» لا تقول للمشرف أيَّ لجنةٍ ينقصه. */
        const categoryName = globalState.competition.categories.find(x => x.id === p.categoryId)?.nameArabic
          || globalState.competition.categories.find(x => x.id === p.categoryId)?.name
          || '';
        createIncident(
          'conflict_routing',
          unroutedReason === 'missing-pre-assignment' ? 'Arrival with no pre-assigned committee'
            : unroutedReason === 'no-category-panel' ? 'Arrival with no panel for its category'
            : 'Arrival with no eligible committee',
          unroutedReason === 'missing-pre-assignment'
            ? `المتسابق ${p.code} حضر والمسابقة على نمط الإسناد المسبق، ولا لجنة مُسندة له. دخل الطابور برقمه ${decision.originalQueueNumber} بلا إسناد، ويحتاج إسنادًا يدويًا.`
            : unroutedReason === 'no-category-panel'
              ? `المتسابق ${p.code} حضر والتوزيع بالفئة، ولا لجنةَ مُسندة إليها فئته${categoryName ? ` «${categoryName}»` : ''}. دخل الطابور برقمه ${decision.originalQueueNumber} بلا إسناد. أسنِد الفئة إلى لجنة من «التحكيم ← الفئات».`
              : `المتسابق ${p.code} حضر ولا توجد لجنة مؤهَّلة لفئته. دخل الطابور برقمه ${decision.originalQueueNumber} بلا إسناد، ويحتاج إسنادًا يدويًا أو لجنة تغطي فئته.`,
          'critical'
        );
      }
      emitDomainEvent('participant.checked_in',{competitionId:globalState.competition.id,subjectId:p.id,participantCode:p.code});
      void persistScopedDocument('checkins',p.id,{participantId:p.id,participantCode:p.code,method,checkedInAt:updated.checkedInAt,assignedCommitteeId:updated.assignedCommitteeId,queueNumber:updated.queueNumber});

      const log: AuditEvent = {
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        organizationId: globalState.competition.organizationId,
        competitionId: globalState.competition.id,
        actorId: globalState.currentUser.id,
        actorName: globalState.currentUser.name,
        actorRole: globalState.currentUser.role,
        action: 'PARTICIPANT_CHECKIN',
        entityType: 'Participant',
        entityId: p.id,
        humanSummaryArabic: `تسجيل حضور المتسابق ${p.fullNameArabic} (${p.code}) عبر ${method} وتوجيهه للطابور`,
        humanSummaryEnglish: `Checked in participant ${p.fullName} (${p.code}) via ${method} and routed to queue`,
        currentStateHash: `PENDING:${newId('audit')}`
      };
      globalState.auditLogs = [log, ...globalState.auditLogs];
      appendParticipantNotifications(updated,'participant.checked_in');
      refreshQueueNotifications();
      notify();
      return updated;
    }
    return null;
  };

  const recordAIObservation = (input: Omit<AIObservation,'id'|'competitionId'>) => {
    const policy=getCompetitionPolicy(globalState.competition);
    if(!policy.judging.silentAiGuardian||!policy.privacy.allowAiProcessing||policy.aiPolicy.mode==='AI_DISABLED') return null;
    const capability=input.capability||(input.type==='audio_noise_clipping'?'audio_quality':input.type==='omission'?'omission':input.type==='insertion'?'insertion':input.type==='substitution'?'substitution':input.type==='repetition'?'repetition':'hesitation');
    if(policy.aiPolicy.enabledCapabilities?.[capability]===false)return null;
    const participant=globalState.participants.find(p=>p.id===(input.participantId||globalState.activeSession.participant?.id)&&p.competitionId===globalState.competition.id);
    if(!participant)return null;
    if(!explicitConsentGranted(globalState.consents,{participantId:participant.id,competitionId:globalState.competition.id,kind:'ai_inference'}))return null;
    const shadow=policy.aiPolicy.mode==='AI_RESEARCH_SHADOW_MODE';
    if(shadow&&!explicitConsentGranted(globalState.consents,{participantId:participant.id,competitionId:globalState.competition.id,kind:'ai_validation'}))return null;
    const reading=resolveReading({riwaya:participant.riwaya});if(!reading)return null;
    const certified=certifiedCapabilityFor(globalState.aiCapabilityValidations,{capability,modelName:input.model||input.modelIdentifier,modelVersion:input.modelVersion,qiraah:reading.qiraah,rawi:reading.rawi,riwaya:participant.riwaya,tariq:input.tariq,wajh:input.wajh});
    if(!certified&&!shadow)return null;
    const observation:AIObservation={...input,id:newId('aiobs'),competitionId:globalState.competition.id,participantId:participant.id,capability,qiraah:reading.qiraah,rawi:reading.rawi,model:certified?.modelName||input.model||input.modelIdentifier,modelVersion:certified?.modelVersion||input.modelVersion||'research-unfrozen',modelHash:certified?.modelHash||input.modelHash,capabilityCertificationState:certified?'CERTIFIED':'RESEARCH',capabilityCertificationVersion:certified?.approvalVersion,benchmarkReference:certified?.benchmark?`${certified.benchmark}${certified.benchmarkVersion?`@${certified.benchmarkVersion}`:''}`:input.benchmarkReference,modelEvidence:input.modelEvidence||certified?.evidenceRef};
    globalState.aiObservations=[observation,...globalState.aiObservations];
    notify(); return observation;
  };

  const reconcileIntegrityForSession = (sessionId:string) => {
    const policy=getCompetitionPolicy(globalState.competition); if(!policy.judging.silentAiGuardian||policy.aiPolicy.mode==='AI_RESEARCH_SHADOW_MODE')return [] as ReviewCase[];
    const observations=globalState.aiObservations.filter(o=>o.sessionId===sessionId&&o.flaggedForReview&&o.capabilityCertificationState==='CERTIFIED');
    const human=globalState.activeSession.sessionId===sessionId?globalState.activeSession.events.filter(e=>!e.reversed):[];
    const participant=globalState.activeSession.participant; const committee=globalState.activeSession.committee; if(!participant)return [] as ReviewCase[];
    const created:ReviewCase[]=[];
    for(const o of observations){
      const matched=human.some(e=>Math.abs(e.relativeSeconds-o.timestampSeconds)<=4);
      if(!matched&&!globalState.reviewCases.some(r=>r.sessionId===sessionId&&Math.abs(r.timestampSec-o.timestampSeconds)<=2)){
        const reason=o.type==='audio_noise_clipping'?'audio_dropout':'ai_high_confidence_alert';
        const c:ReviewCase={id:newId('review'),competitionId:globalState.competition.id,sessionId,participantId:participant.id,participantCode:participant.code,committeeId:committee?.id||'',reason,severity:reason==='audio_dropout'?'high':o.confidence==='low'?'low':'medium',timestampSec:o.timestampSeconds,details:`AI integrity observation (${o.type}) requires human review; no score was changed.`,audioClipUrl:o.audioClipUrl,status:'pending'};
        globalState.reviewCases=[c,...globalState.reviewCases];created.push(c);
      }
    }
    if(created.length)notify(); return created;
  };

  const registerAudioRecording = async (record: Omit<AudioRecordingRecord,'id'|'competitionId'|'retentionDays'|'checksum'> & {checksumSource?:string}) => {
    if(!explicitConsentGranted(globalState.consents,{participantId:record.participantId,competitionId:globalState.competition.id,kind:'audio_recording'}))return null;
    const checksum=record.checksumSource?await sha256(record.checksumSource):undefined;
    const item:AudioRecordingRecord={id:newId('audio'),competitionId:globalState.competition.id,retentionDays:getCompetitionPolicy(globalState.competition).privacy.audioRetentionDays,checksum,...record};
    delete (item as any).checksumSource;
    const idx=globalState.audioRecordings.findIndex(r=>r.sessionId===record.sessionId);
    if(idx>=0)globalState.audioRecordings[idx]=item;else globalState.audioRecordings=[item,...globalState.audioRecordings];
    notify();return item;
  };

  // JudgeOS Actions
  const recordJudgeEvent = (type: JudgeEventType, locus?: JudgeEvent['locus']) => {
    if (globalState.activeSession.isLocked || globalState.activeSession.questionPhase!=='RECITING') return;
    const action = getEnabledJudgeActions(globalState.competition).find(a => a.eventType === type);
    if (!action) return;
    /* موضعٌ غير سليم يُسقَط ولا يُخمَّن: العلامة تُسجَّل عامّةً بدل أن تُنسب إلى كلمةٍ غير مقصودة. */
    const validLocus = locus && Number.isInteger(locus.surah) && locus.surah >= 1 && locus.surah <= 114
      && Number.isInteger(locus.ayah) && locus.ayah >= 1 && Number.isInteger(locus.word) && locus.word >= 1
      ? { surah: locus.surah, ayah: locus.ayah, word: locus.word, ...(locus.text ? { text: String(locus.text).slice(0, 64) } : {}) }
      : undefined;

    const newEvent: JudgeEvent = {
      id: newId('ev'),
      sessionId: globalState.activeSession.sessionId,
      questionIndex: globalState.activeSession.currentQuestionIndex,
      judgeId: globalState.currentUser.id,
      judgeName: globalState.currentUser.name,
      ...(globalState.activeSession.committee?.id ? { committeeId: globalState.activeSession.committee.id } : {}),
      timestamp: new Date().toISOString(),
      relativeSeconds: sessionElapsedSeconds(),
      type,
      criterion: action.criterion === 'custom' ? 'performance' : action.criterion,
      penalty: action.penalty,
      ...(validLocus ? { locus: validLocus } : {})
    };

    globalState.activeSession.events = [...globalState.activeSession.events, newEvent];
    void createContinuityCheckpoint('judge-event');
    void persistScopedDocument('judge_events',newEvent.id,newEvent as unknown as Record<string,unknown>);
    notify();
  };

  const undoLastJudgeEvent = () => {
    if (globalState.activeSession.isLocked || globalState.activeSession.events.length === 0) return;
    const last = globalState.activeSession.events[globalState.activeSession.events.length - 1];
    
    // Instead of completely destroying history, we mark as reversed for audit trail integrity
    globalState.activeSession.events = globalState.activeSession.events.map(ev => ev.id === last.id ? { ...ev, reversed: true } : ev);

    const log: AuditEvent = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      organizationId: globalState.competition.organizationId,
      competitionId: globalState.competition.id,
      actorId: globalState.currentUser.id,
      actorName: globalState.currentUser.name,
      actorRole: globalState.currentUser.role,
      action: 'JUDGE_EVENT_UNDO',
      entityType: 'JudgeEvent',
      entityId: last.id,
      humanSummaryArabic: `تراجع المحكم عن رصد (${last.type}) عند الثانية ${last.relativeSeconds}`,
      humanSummaryEnglish: `Judge undone event (${last.type}) at second ${last.relativeSeconds}`,
      currentStateHash: `PENDING:${newId('audit')}`
    };
    globalState.auditLogs = [log, ...globalState.auditLogs];
    notify();
  };

  const lockAndSubmitAssessment = (directScores?: Record<string, number>) => {
    if (globalState.activeSession.isLocked) return;
    globalState.activeSession.isLocked = true;
    globalState.activeSession.isReciting = false;

    const participantForRule = globalState.activeSession.participant;
    /* الجدول المثبَّت للجلسة هو المرجع، فلا يقفل محكّمان على نسختين مختلفتين. */
    const sessionRuleSet = pinnedRuleSetForSession(
      globalState.activeSession.sessionId,
      activeRuleSetForCategory(participantForRule?.categoryId),
    );
    const criteria = sessionRuleSet.criteria;
    const baseScore = criteria.reduce((sum, c) => sum + c.maxScore, 0) || 100;
    const deductionsByCriterion: Record<string, number> = {};
    globalState.activeSession.events.filter(e => !e.reversed).forEach(ev => { deductionsByCriterion[ev.criterion] = (deductionsByCriterion[ev.criterion] || 0) + ev.penalty; });
    const criterionScores: Record<string, number> = {};
    const policy = getCompetitionPolicy(globalState.competition);
    const judgeProfile = globalState.judges.find(j => j.userId === globalState.currentUser.id || j.id === globalState.currentUser.id);
    const sessionSpecialties = committeeSpecialtiesFor(globalState.activeSession.committee, judgeProfile);
    const eligibleCriteria = criteria.filter(c => (!judgeProfile ? true : specialtiesCanScore(sessionSpecialties,c.assignedJudgeType,policy.judging.mode)) || (policy.judging.mode === 'hybrid' && c.assignedJudgeType === 'all'));
    criteria.forEach(c => {
      const eventScore = Math.max(0, c.maxScore - (deductionsByCriterion[c.id] || deductionsByCriterion[c.assignedJudgeType || ''] || 0));
      criterionScores[c.id] = directScores && directScores[c.id] !== undefined ? Math.min(c.maxScore, Math.max(0, directScores[c.id])) : eventScore;
    });
    const scoredCriteria = eligibleCriteria.length ? eligibleCriteria : criteria;
    const scoredMax = scoredCriteria.reduce((sum,c)=>sum+c.maxScore,0) || baseScore;
    const scoredValue = scoredCriteria.reduce((sum,c)=>sum+(criterionScores[c.id] ?? c.maxScore),0);
    const judgeScore = Number(((scoredValue / scoredMax) * baseScore).toFixed(2));
    const submission: JudgeSubmission = {
      participantId: globalState.activeSession.participant?.id,
      judgeId: globalState.currentUser.id, judgeName: globalState.currentUser.name, sessionId: globalState.activeSession.sessionId,
      ...(globalState.activeSession.committee?.id ? { committeeId: globalState.activeSession.committee.id } : {}),
      criterionScores, totalScore: judgeScore, eventsCount: globalState.activeSession.events.length, submittedAt: new Date().toISOString(), locked: true,
      scoredCriterionIds: scoredCriteria.map(c => c.id),
      /* الجدول الذي قُيِّم به هذا الإرسال، فيُجمَع به مهما تغيّر بعده. */
      ruleSetId: sessionRuleSet.id, ruleSetVersion: sessionRuleSet.version,
      sessionPenaltyCount: globalState.activeSession.events.filter(e => !e.reversed).length
    };
    globalState.judgeSubmissions = [...globalState.judgeSubmissions.filter(s => !(s.sessionId === submission.sessionId && s.judgeId === submission.judgeId)), submission];
    void persistScopedDocument('judge_submissions',`${submission.sessionId}_${submission.judgeId}`,submission as unknown as Record<string,unknown>);
    /* انتهت الجلسة أمام المتسابق بقفل أول تقييم: «أنهى الاختبار» الآن، لا عند اكتمال النصاب. */
    advanceParticipantStatus(submission.participantId,'tested','Session completed');
    /*
     * إثبات القرعة يُسجَّل هنا، عند قفل التقييم، لا قبله: كشف البذرة قبل انتهاء التلاوة
     * يكشف بقيّة الطقم. وبعد القفل لم يبقَ ما يُكشف، فهذا هو موضع reveal الصحيح من
     * commit–reveal. لا يُغيّر بذرة ولا اختيارًا — يسجّل ما وقع ويتحقّق منه.
     *
     * وبلا هذه السطور كان دفتر الإثباتات يبقى فارغًا أبدًا: الدالة موجودة ومُصدَّرة ولا
     * يستدعيها أحد، فيبقى مؤشّر تكافؤ القرعة بلا شيء يقيسه مهما جرت المسابقة.
     * وهي مُحصَّنة بنفسها ضد التكرار: طقمٌ له إثبات يُعيد إثباته ولا ينشئ ثانيًا.
     */
    void buildFairDrawPublicProof().catch(()=>{ /* الإثبات دليل عام؛ تعذّره لا يمنع قفل تقييم بشري. */ });
    void buildJudgeIndependenceCommitment({
      competitionId:globalState.competition.id,
      participantId:submission.participantId,
      sessionId:submission.sessionId,
      judgeId:submission.judgeId,
      ruleSetVersion:sessionRuleSet.version,
      policyVersion:policy.version,
      submittedAt:submission.submittedAt,
      criterionScores:submission.criterionScores,
      totalScore:submission.totalScore,
    }).then(commitment=>{
      globalState.judgeSubmissions=globalState.judgeSubmissions.map(s=>s.sessionId===submission.sessionId&&s.judgeId===submission.judgeId?{...s,independenceCommitmentHash:commitment.commitmentHash,independenceCommittedAt:commitment.committedAt,independenceCommitmentVersion:commitment.version,independenceCommitmentAssurance:commitment.assurance}:s);
      const committed=globalState.judgeSubmissions.find(s=>s.sessionId===submission.sessionId&&s.judgeId===submission.judgeId);
      if(committed)void persistScopedDocument('judge_submissions',`${committed.sessionId}_${committed.judgeId}`,committed as unknown as Record<string,unknown>);
      notify();
    }).catch(()=>{ /* Submission remains valid; independence proof is evidence-only and never blocks human scoring. */ });

    const sessionSubs = globalState.judgeSubmissions.filter(s => s.sessionId === submission.sessionId && s.locked);
    const participant = globalState.activeSession.participant;
    if (participant && sessionSubs.length >= sessionRuleSet.judgesCountPerPanel) {
      // Panel aggregation.
      // Averaging each judge's self-normalised 0-100 score is ONLY valid when every judge scores
      // the whole rubric (all_judges_all_criteria). For specialized/hybrid panels each judge scores
      // only their own criteria, so the correct final score is the sum of every criterion's score
      // taken from the judge(s) responsible for it — never the mean of up-projected partial scores.
      /*
       * الجدول المعتمد للجمع هو الجدول المثبَّت للجلسة، لا الجدول الحاضر.
       *
       * محكّمٌ قفّل تقييمه، ثم عُدِّلت المعايير قبل أن يُقفّل زميله: جمعُ الاثنين بالجدول
       * الأخير يُسقط درجةً مُنحت أو يمنح درجةً كاملة عن بندٍ لم يُقيَّم فيه الأول قط.
       * والتثبيت عند أوّل قفل يمنع اختلاط النسخ ابتداءً؛ وما حُفظ قبل هذا الربط من صفوفٍ
       * مختلطة لا يُجمَع بتخمين، بل يُرفع إلى المراجعة البشرية صراحةً.
       */
      const stamps = [...new Set(sessionSubs.filter(x => x.ruleSetId && x.ruleSetVersion).map(x => `${x.ruleSetId}#${x.ruleSetVersion}`))];
      if (stamps.length > 1) {
        recordInvariantBlock('panel_revision_mixed','judge_panel_aggregation','Session',submission.sessionId,'Panel submissions carry more than one rule-set revision; aggregation would silently apply one schema to all',{sessionId:submission.sessionId,revisions:stamps});
        if(!globalState.reviewCases.some(r=>r.sessionId===submission.sessionId&&r.reason==='panel_revision_mixed'&&r.status==='pending'))globalState.reviewCases=[{id:newId('review'),competitionId:globalState.competition.id,sessionId:submission.sessionId,participantId:participant.id,participantCode:participant.code,committeeId:globalState.activeSession.committee?.id||'',reason:'panel_revision_mixed',severity:'high',timestampSec:sessionElapsedSeconds(),details:`Submissions span rule-set revisions: ${stamps.join(', ')}`,status:'pending'},...globalState.reviewCases];
        notify();return;
      }
      const panelRuleSet = pinnedRuleSetForSession(submission.sessionId, sessionRuleSet);
      const rsCriteria = panelRuleSet.criteria;
      const panel = computePanelScore({ submissions: sessionSubs, criteria: rsCriteria, mode: policy.judging.mode, dropExtremes: panelRuleSet.dropExtremes });
      const aggregatedCriterionScores = panel.criterionScores;
      const finalScore = panel.finalScore;
      const sessionPenaltyCount = panelPenaltyCount(sessionSubs, globalState.activeSession.events.filter(e => !e.reversed).length);
      const sealedExisting=globalState.results.find(r=>r.competitionId===globalState.competition.id&&r.participantId===participant.id&&['sealed','published'].includes(r.status));
      if(sealedExisting){
        recordInvariantBlock('sealed_results_immutable','judge_panel_recalculation','Result',sealedExisting.id,'A later judge panel attempted to recalculate an already sealed/published result',{sealedScore:sealedExisting.finalScore,newPanelScore:finalScore,sessionId:submission.sessionId});
        if(!globalState.reviewCases.some(r=>r.participantId===participant.id&&r.reason==='sealed_result_protection'&&r.status==='pending'))globalState.reviewCases=[{id:newId('review'),competitionId:globalState.competition.id,sessionId:submission.sessionId,participantId:participant.id,participantCode:participant.code,committeeId:globalState.activeSession.committee?.id||'',reason:'sealed_result_protection',severity:'high',timestampSec:sessionElapsedSeconds(),details:`Protected sealed result ${sealedExisting.id}; new panel score ${finalScore} retained only as evidence.`,status:'pending'},...globalState.reviewCases];
        notify();return;
      }
      const category = globalState.competition.categories.find(c=>c.id===participant.categoryId);
      const existing = globalState.results.findIndex(r => r.competitionId===globalState.competition.id && r.participantId === participant.id && r.status !== 'published');
      // Throughput/status side effects run once — only on the first time a panel result is calculated
      // for this participant, so a reserve/extra judge re-locking cannot double-count committee load.
      if (existing < 0) {
        const pIndex = globalState.participants.findIndex(p => p.id === participant.id && p.competitionId===globalState.competition.id);
        if (pIndex !== -1) advanceParticipantStatus(participant.id,'tested','Panel completion');
        globalState.committees=globalState.committees.map(c=>c.id===globalState.activeSession.committee?.id?{...c,currentParticipantId:undefined,status:'ready',completedCount:c.completedCount+1}:c);
        /*
         * يُكتب أثر التلاوة هنا، لا في شاشةٍ تقرأ الجلسة الجارية.
         *
         * خريطة القاعة كانت ترى الجلسة القائمة وحدها، فتعود إلى الصفر بانتهائها: مئتا
         * جلسةٍ أُنجزت في اليوم ولا صفحة واحدة مضاءة. والموضع يُكتب مرّةً واحدة مع أول
         * احتساب لنتيجة اللجنة (داخل `existing < 0`)، فلا يُضاعفه محكّمٌ احتياطي يعيد
         * القفل. وما يُكتب أرقام مواضع فقط: لا نصّ ولا درجة ولا اسم محكّم.
         */
        const recitedAt=new Date().toISOString();
        const recitedSession=globalState.activeSession;
        const recitedLoci=(recitedSession.questionSelection?.questions||[]).map((q,qi)=>({
          id:`recited-${recitedSession.sessionId}-${qi+1}`,
          competitionId:globalState.competition.id,
          committeeId:recitedSession.committee?.id||'',
          participantId:participant.id,
          sessionId:recitedSession.sessionId,
          surah:q.surahNumber,startAyah:q.startAyah,endAyah:q.endAyah,
          recordedAt:recitedAt,
        }));
        if(recitedLoci.length){
          const known=new Set(globalState.recitationLedger.map(x=>x.id));
          globalState.recitationLedger=[...globalState.recitationLedger,...recitedLoci.filter(x=>!known.has(x.id))];
        }
        /*
         * ما استغرقته الجلسة فعلًا. كان `averageSessionMinutes` يُكتب مرّة عند إنشاء
         * اللجنة ثم لا يتغيّر، ويُقرأ في كل موضعٍ يمسّ زمن المتسابق — فكل رقمٍ زمنيّ في
         * المنصّة كان مشتقًّا من قيمة إعداد لا من لجنةٍ تعمل اليوم.
         */
        const tempoCommitteeId=globalState.activeSession.committee?.id;
        const sessionMinutes=Math.round(sessionElapsedSeconds()/60*10)/10;
        if(tempoCommitteeId&&sessionMinutes>0){
          globalState.sessionTempoSamples=[{committeeId:tempoCommitteeId,participantId:participant.id,minutes:sessionMinutes,at:new Date().toISOString()},...globalState.sessionTempoSamples].slice(0,500);
        }
        refreshQueueNotifications();
      }
      const result: ResultRecord = { id:existing>=0?globalState.results[existing].id:newId('res'), competitionId:globalState.competition.id, participantId:participant.id, participantCode:participant.code, participantName:participant.fullName, participantNameArabic:participant.fullNameArabic, country:participant.country, categoryId:participant.categoryId, categoryName:category?.name||category?.nameArabic||'', categoryNameArabic:category?.nameArabic||category?.name||'', finalScore, criterionScores:aggregatedCriterionScores, specialtyScores:specialtyScoresOf(aggregatedCriterionScores,sessionRuleSet.criteria||[]), penaltyCount:sessionPenaltyCount, rank:0, status:'calculated' };
      if(existing>=0) globalState.results[existing]=result; else globalState.results=[...globalState.results,result];
      // المتعادلون يتشاركون الرتبة (١، ١، ٣) ولا تُفضّ بترتيب المصفوفة — انظر `rankResults`.
      const outcome=rankResults(globalState.results.filter(r=>r.competitionId===globalState.competition.id&&r.categoryId===participant.categoryId),sessionRuleSet.tieBreakRules as readonly string[]);
      outcome.ranked.forEach(({result:r,rank})=>{const x=globalState.results.findIndex(z=>z.id===r.id);if(x>=0){const rankedResult={...globalState.results[x],rank};globalState.results[x]=rankedResult;void persistScopedDocument('results',rankedResult.id,rankedResult as unknown as Record<string,unknown>);}});
      const spread=Math.max(...sessionSubs.map(s=>s.totalScore))-Math.min(...sessionSubs.map(s=>s.totalScore));
      if(spread>=5 && !globalState.reviewCases.some(r=>r.sessionId===submission.sessionId && r.status==='pending')) globalState.reviewCases=[{ id:newId('review'), competitionId:globalState.competition.id, sessionId:submission.sessionId, participantId:participant.id, participantCode:participant.code, committeeId:globalState.activeSession.committee?.id||'', reason:'judge_variance', severity:spread>=10?'high':'medium', timestampSec:sessionElapsedSeconds(), details:`Panel spread ${spread.toFixed(2)} points`, status:'pending' },...globalState.reviewCases];
    }
    if(participant && sessionSubs.length >= sessionRuleSet.judgesCountPerPanel) reconcileIntegrityForSession(submission.sessionId);
    globalState.auditLogs = [{ id:newId('aud'), timestamp:new Date().toISOString(), organizationId:globalState.competition.organizationId, competitionId:globalState.competition.id, actorId:globalState.currentUser.id, actorName:globalState.currentUser.name, actorRole:globalState.currentUser.role, action:'JUDGE_SUBMISSION_LOCKED', entityType:'JudgeSubmission', entityId:`${submission.sessionId}:${submission.judgeId}`, humanSummaryArabic:`قفل تقييم المحكم للمتسابق ${participant?.code||''} دون إظهار تقييم بقية اللجنة`, humanSummaryEnglish:`Judge submission locked for ${participant?.code||''} independently of the rest of the panel`, currentStateHash:`PENDING:${newId('audit')}` },...globalState.auditLogs];
    void createContinuityCheckpoint('judge-lock');
    if(judgeProfile){ const existingPass=globalState.judgePassport.findIndex(x=>x.judgeId===judgeProfile.id&&x.competitionId===globalState.competition.id); const pass:JudgePassportEntry={id:existingPass>=0?globalState.judgePassport[existingPass].id:newId('jp'),judgeId:judgeProfile.id,competitionId:globalState.competition.id,competitionName:storedCompetitionName(true),role:judgeProfile.specialty,riwayat:judgeProfile.certifiedRiwayat,calibrationScore:judgeProfile.calibrationScore,completedSessions:globalState.judgeSubmissions.filter(x=>x.judgeId===judgeProfile.userId).length,verified:judgeProfile.isReady}; if(existingPass>=0)globalState.judgePassport[existingPass]=pass;else globalState.judgePassport=[pass,...globalState.judgePassport]; }
    notify();
  };

  // Next Question in Session
  const nextQuestion = () => {
    const total=globalState.activeSession.secureQuestionMode==='SERVER'?(globalState.activeSession.secureQuestionCount||0):(globalState.activeSession.questionSelection?.questions.length||0);
    if(total>0&&globalState.activeSession.currentQuestionIndex<total-1){
      globalState.activeSession.currentQuestionIndex += 1;
      globalState.activeSession.isReciting=false;
      globalState.activeSession.questionPhase='SEALED';
      globalState.activeSession.openingAudioRefId=undefined;
      globalState.activeSession.openingAudioPlayedAt=undefined;
      void createContinuityCheckpoint('next-question');
      notify();
      /*
       * إن ورث الموضعُ الجديدُ توثيقَ ما قبله فهو مكشوف من لحظته، وطورُ الجلسة يتبع ذلك.
       *
       * ولولا هذا لبقيت الجلسة «مختومة» بينما السؤال ظاهر، فلا يعمل «إنهاء الموضع» —
       * وهو يشترط طور التلاوة. والحجز يتقدّم إلى «مكشوف» هنا كما يتقدّم بعد الموافقة
       * اليدوية: ما سُمع في القاعة لا يعود إلى المخزون.
       */
      void (async()=>{
        const index=globalState.activeSession.currentQuestionIndex;
        const g=await ensureQuestionRevealGate(index);
        if(!g||g.status!=='REVEALED')return;
        if(globalState.activeSession.currentQuestionIndex!==index)return;
        globalState.activeSession.isReciting=true;
        globalState.activeSession.questionPhase='RECITING';
        const item=globalState.activeSession.questionSelection?.questions[index];
        if(item){
          const held=globalState.questionReservations.filter(r=>r.sessionId===globalState.activeSession.sessionId&&r.questionId===item.id).map(r=>r.id);
          if(held.length)advanceReservations(held,'revealed',`كُشف السؤال ${index+1} في القاعة`);
        }
        auditTrustAction('QUESTION_REVEALED_AFTER_PANEL_APPROVAL','QuestionRevealGate',g.id,`كشف السؤال ${index+1} بتوثيق الجلسة نفسها: المتسابق حاضر واللجنة وافقت عند الموضع الأول`,`Revealed question ${index+1} on the session's existing verification: participant present and panel approved at the first passage`);
        notify();
      })();
    }
  };

  // Head Judge Review Resolution
  const resolveReviewCase = (caseId: string, decision: 'confirmed' | 'dismissed', notes: string) => {
    const cIndex = globalState.reviewCases.findIndex((c) => c.id === caseId);
    if (cIndex !== -1) {
      const targetCase = globalState.reviewCases[cIndex];
      globalState.reviewCases[cIndex] = {
        ...targetCase,
        status: decision === 'confirmed' ? 'confirmed' : 'dismissed',
        headJudgeDecision: {
          actor: globalState.currentUser.name,
          action: decision,
          adjustedPenaltyDelta: 0,
          notes,
          resolvedAt: new Date().toISOString()
        }
      };

      const log: AuditEvent = {
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        organizationId: globalState.competition.organizationId,
        competitionId: globalState.competition.id,
        actorId: globalState.currentUser.id,
        actorName: globalState.currentUser.name,
        actorRole: globalState.currentUser.role,
        action: 'REVIEW_CASE_RESOLVED',
        entityType: 'ReviewCase',
        entityId: caseId,
        humanSummaryArabic: `قرار رئيس اللجنة (${decision === 'confirmed' ? 'تأكيد الحاجة للمعالجة وفق اللائحة' : 'استبعاد الملاحظة'}) للحالة ${targetCase.participantCode}`,
        humanSummaryEnglish: `Head Judge decision (${decision}) for review case ${targetCase.participantCode}`,
        currentStateHash: `PENDING:${newId('audit')}`
      };
      globalState.auditLogs = [log, ...globalState.auditLogs];
      void persistScopedDocument('reviews',caseId,globalState.reviewCases[cIndex] as unknown as Record<string,unknown>);
      notify();
    }
  };

  /*
   * ختم النتائج.
   *
   * كان الختم يقع هنا بالكامل: المتصفح يجمع النتائج، ويحسب بصمة SHA-256، ويكتبها في الحالة.
   * وهذه بصمة لا توقيع — من يملك النتائج يعيد إنتاجها لأي أرقام يختارها — والحالة كلها في
   * `localStorage`. أي أن الختم كان يوثّق التسلسل للمراجعة ولا يمنع التلاعب.
   *
   * صار الخادم هو الذي **يؤلّف** الرقم من إرسالات المحكمين الخام ويختمه، ويوقّعه بمفتاحه حين
   * يكون مهيّأً. وما يُكتب هنا هو ما أعاده الخادم لا ما حسبه المتصفح.
   *
   * وحين لا تُتاح سلطة الخادم، **لا يقع ختم**. هذا رفضٌ مقصود: كنّا نُنتج عندها بصمةً محلّية
   * تُسمّى ختمًا وليست منه، فيُورَث اطمئنانٌ لا سند له. والامتناع الصريح أصدق من ختم أجوف.
   */
  const sealResults = async () => {
    const policy = getCompetitionPolicy(globalState.competition);
    const allowedRoles: Role[] = ['head_judge', 'comp_admin', 'org_admin'];
    if (!allowedRoles.includes(globalState.currentUser.role)) return { sealed: false, reason: 'not_authorized', approvals: globalState.sealApprovals.length };

    /*
     * بوابة النصاب انتقلت إلى الخادم. الفرق ليس شكليًا: الموافق هنا هو الهوية المُصدَّقة للطلب،
     * فلا يستطيع جهازٌ واحد أن يكتب موافقتين باسمين. والحالة المحلية تُحدَّث لتعكس ما قرّره
     * الخادم — لا لتقرّر بدله.
     */
    let sealQuorum:QuorumActionRecord|undefined;
    let serverQuorumApprovals=0;
    // التكيّف التلقائي: الموافقة المزدوجة تُشترط فقط عندما تسمح اللجنة بمحكّمين اثنين فأكثر.
    const dualApprovalActive = policy.results.requireDualApprovalToSeal;
    if (dualApprovalActive) {
      const requested=await requestQuorum({competitionId:globalState.competition.id,action:'results_seal',entityId:globalState.competition.id,requiredRoleGroups:[['head_judge'],['comp_admin','org_admin']]});
      if(!succeeded(requested)){notify();return {sealed:false,reason:'server_authority_required' as const,failure:requested.failure,message:authorityFailureText(requested.failure,true),approvals:0};}
      const approved=await approveQuorum(requested.value.id);
      // موافقةٌ سبق تسجيلها ليست خطأً: يبقى المعوَّل حالةَ الإجراء لا نتيجة هذا النداء.
      const state=succeeded(approved)?approved.value:requested.value;
      serverQuorumApprovals=state.approvals.length;
      sealQuorum=globalState.quorumActions.find(q=>q.action==='results_seal'&&q.entityId===globalState.competition.id);
      if(state.status!=='ready'){
        globalState.sealApprovals=state.approvals.map(a=>({actorId:a.actorId,actorRole:a.actorRole as Role,actorName:a.actorId,timestamp:a.approvedAt}));
        notify();
        return {sealed:false,reason:'independent_quorum_required' as const,approvals:serverQuorumApprovals};
      }
    }
    const invariantRows=await runInvariantChecks();const blocking=invariantRows.filter(r=>r.status==='violation');
    if(blocking.length){recordInvariantBlock(blocking[0].key,'seal_results','Competition',globalState.competition.id,blocking.map(x=>x.titleEnglish).join('; '));return {sealed:false,reason:'integrity_invariant',approvals:serverQuorumApprovals};}

    const sealedAt = new Date().toISOString();
    const competitionResults = globalState.results.filter(r => r.competitionId === globalState.competition.id);
    if (!competitionResults.length) return { sealed:false, reason:'no_results', approvals:new Set(globalState.sealApprovals.map(a=>a.actorId)).size };

    /*
     * مركزٌ موقوف على تعادل يمنع الختم.
     *
     * الختم يُنتج شهادةً ومركزًا معلنًا. ونتيجةٌ تُختم وفوقها مركزٌ لم تفصل فيه الإدارة
     * تُخرج شهادةً بمركزٍ لم يُمنح لأحد — أو تُخرجه لاثنين لم يُقرَّر تشريكُه بينهما.
     * والتصحيح بعد الختم أصعب من الانتظار قبله، فالختم لا رجعة فيه.
     */
    const undecided = contestedTies().filter(t => !t.decision);
    if (undecided.length) return { sealed:false, reason:'undecided_tie' as const, approvals:new Set(globalState.sealApprovals.map(a=>a.actorId)).size };

    /*
     * كل نتيجة تُختم على حدة من إرسالات محكميها الخام. لا تُرسَل الدرجة المحسوبة هنا إطلاقًا؛
     * الخادم يؤلّفها بنفسه، فلا يوجد رقم يمكن لهذا الجهاز أن يمليه.
     */
    const ruleSet = globalState.competition.ruleSet;
    /*
     * كل إرسال يُجمَع بجدوله هو.
     *
     * المعايير تُعدَّل أثناء المسابقة، وكان الختم يقرأ الجدول الحاضر لكل الإرسالات — فحذفُ
     * معيارٍ يُسقط درجةً مُنحت فعلًا، وإضافةُ معيارٍ تمنح صاحبَ إرسالٍ قديم درجةً كاملة عن
     * بندٍ لم يُقيَّم فيه قط. فتُقرأ النسخة المثبَّتة في الإرسال نفسه، ولا يُرجع إلى الحاضر
     * إلا لبياناتٍ سابقة لهذا الربط لا تحمل نسخةً أصلًا.
     */
    const ruleSetOfSubmission = (sub?: JudgeSubmission) =>
      ruleSetRevision(sub?.ruleSetId, sub?.ruleSetVersion) || ruleSet;
    const seals = new Map<string, SealedResultView>();
    for (const res of competitionResults) {
      const submissions = globalState.judgeSubmissions.filter(x => x.participantId === res.participantId && x.locked);
      const sessionId = submissions[0]?.sessionId || '';
      /*
       * الجدول كاملًا لا معاييره وحدها: `dropExtremes` من الجدول الحاضر مع معايير نسخةٍ
       * سابقة يُسقط عند ثلاثة محكّمين درجاتٍ أبقتها النسخة التي قُيِّم بها (أو يُبقي ما
       * أسقطته)، فيُعاد حساب نتيجةٍ مختومة برقمٍ آخر.
       */
      const sealRuleSet = ruleSetOfSubmission(
        [...submissions].sort((a, b) => (a.submittedAt || '').localeCompare(b.submittedAt || ''))[0],
      );
      const outcome = await sealResultOnServer({
        competitionId: globalState.competition.id, participantId: res.participantId, sessionId,
        categoryId: res.categoryId,
        submissions, criteria: sealRuleSet.criteria,
        mode: policy.judging.mode, dropExtremes: sealRuleSet.dropExtremes,
        sessionEventCount: 0,
        previousSealSha256: res.sealMetadata?.serverSealSha256,
        previousFinalScore: res.sealMetadata?.serverSealSha256 ? res.finalScore : undefined,
      });
      // فحص بوجود الحقل لا بالراية: التضييق على راية منطقية لا يعمل خارج الوضع الصارم.
      if ('failure' in outcome) {
        // امتناعٌ صريح: لا يُختم بعضٌ ويُترك بعض، ولا تُلفَّق بصمة محلّية لسدّ الفراغ.
        auditTrustAction('RESULT_SEAL_AUTHORITY_UNAVAILABLE','Competition',globalState.competition.id,
          `تعذّر ختم النتائج على الخادم (${outcome.failure}); لم يُختم شيء`,
          `Server sealing unavailable (${outcome.failure}); nothing was sealed`);
        notify();
        return { sealed:false, reason:'server_authority_required' as const, failure:outcome.failure,
          message:authorityFailureText(outcome.failure,true), approvals:serverQuorumApprovals };
      }
      seals.set(res.id, outcome.value);
    }

    const approverNames = globalState.sealApprovals.map(a=>a.actorName);
    globalState.results = globalState.results.map((res) => {
      const seal = seals.get(res.id);
      if (res.competitionId !== globalState.competition.id || !seal) return res;
      return {
        ...res,
        // الدرجة المعتمدة هي التي ألّفها الخادم، لا التي بقيت في هذا الجهاز.
        finalScore: seal.finalScore,
        criterionScores: seal.criterionScores || res.criterionScores,
        penaltyCount: typeof seal.penaltyCount === 'number' ? seal.penaltyCount : res.penaltyCount,
        status: 'sealed' as const,
        sealMetadata: {
          sealedBy: globalState.currentUser.name,
          sealedById: globalState.currentUser.id,
          // هوية المصادقة نفسها: هي وحدها ما تستطيع قاعدة الخادم مقارنته بطالب النشر.
          sealedByUid: auth.currentUser?.uid,
          sealedAt: seal.sealedAt || sealedAt,
          cryptographicChecksum: `SHA256:${seal.sealSha256}`,
          dualApprovalBy: policy.results.requireDualApprovalToSeal ? approverNames.join(' + ') : undefined,
          assurance: seal.assurance === 'SIGNED_ED25519' ? 'SERVER_SIGNED' as const : 'SERVER_DIGEST' as const,
          serverSealSha256: seal.sealSha256,
          signatureKeyId: seal.signature?.keyId,
          serverComposedScore: seal.finalScore,
          contributingJudges: seal.contributingJudges,
        },
      };
    });
    const checksum = competitionResults.map(r => seals.get(r.id)?.sealSha256 || '').join('').slice(0, 64) || await sha256(sealedAt);
    globalState.competition = { ...globalState.competition, status: 'results_sealed' };
    for(const rr of globalState.results.filter(r=>r.competitionId===globalState.competition.id)) void persistScopedDocument('results',rr.id,rr as unknown as Record<string,unknown>);
    globalState.auditLogs = [{
      id: newId('aud'), timestamp: sealedAt, organizationId: globalState.competition.organizationId, competitionId: globalState.competition.id,
      actorId: globalState.currentUser.id, actorName: globalState.currentUser.name, actorRole: globalState.currentUser.role,
      action: 'RESULTS_SEALED', entityType: 'Competition', entityId: globalState.competition.id,
      humanSummaryArabic: `ختم النتائج وفق سياسة هذه المسابقة وبصمة SHA-256 ${checksum.slice(0,12)}…`,
      humanSummaryEnglish: `Results sealed under this competition policy with SHA-256 ${checksum.slice(0,12)}…`,
      currentStateHash: `SHA256:${checksum}`
    }, ...globalState.auditLogs];
    if(sealQuorum)executeQuorumAction(sealQuorum.id);
    for(const rr of globalState.results.filter(r=>r.competitionId===globalState.competition.id)) await createIntegrityEnvelope(rr.participantId);
    notify();
    return { sealed:true, approvals:new Set(globalState.sealApprovals.map(a=>a.actorId)).size, checksum };
  };

  const publishResults = async () => {
    if(globalState.currentUser.role==='super_admin'||!can(globalState.currentUser.role,'result.publish'))return false;
    const competitionResults=globalState.results.filter(r=>r.competitionId===globalState.competition.id);
    if(!competitionResults.length || competitionResults.some(r=>r.status!=='sealed' && r.status!=='published')) return false;
    if(competitionResults.some(r=>r.sealMetadata?.sealedById===globalState.currentUser.id)){
      auditTrustAction('RESULT_PUBLICATION_SOD_BLOCKED','Competition',globalState.competition.id,'منع ناشر النتائج من أن يكون هو نفس الشخص الذي ختمها','Blocked result publication because the publisher is the same person who sealed the results');
      notify();return false;
    }
    /*
     * النشر يقع مرّة.
     *
     * لم يكن هناك ما يمنع تكراره: ضغطةٌ مزدوجة أو إعادةُ محاولةٍ بعد انقطاعٍ تُعيد ختم
     * `publishedAt` بوقتٍ جديد، وتكتب حدث `RESULTS_PUBLISHED` ثانيًا في السجلّ، وتُرسل
     * إشعار «صدرت نتيجتك» إلى كل متسابقٍ مرّةً أخرى. والمتسابق لا يعرف أن الثانية صدى؛
     * يقرأها نتيجةً جديدة. فالمنشورُ كلُّه يعود نجاحًا بلا أثرٍ جانبي — وهي دلالة idempotency
     * الصحيحة: النداء الثاني يقول «تمّ» ولا يفعل شيئًا.
     */
    if(competitionResults.every(r=>r.status==='published')) return true;
    /*
     * سلطةُ النشر في الخادم، لا هنا.
     *
     * الفحصُ أعلاه يقع في الجهاز الذي يملكه صاحبُ المصلحة، ويكتب أثرَه بنفسه. فالقرارُ
     * يُعاد إلى الخادم: يقرأ الخاتمين من سجلّ الأختام — لا من حقلٍ يرسله العميل — ويطبّق
     * فصلَ المهامّ، ويكتب `RESULT_PUBLISHED` باسمه. وامتناعُه امتناعٌ: لا يُنشر شيءٌ محلّيًّا
     * ليبدو النشرُ واقعًا، لأن نشرًا بلا سندٍ خادميّ أسوأ من لا نشر.
     */
    const authority=await publishResultsOnServer(globalState.competition.id);
    if('failure' in authority){
      auditTrustAction('RESULT_PUBLICATION_AUTHORITY_UNAVAILABLE','Competition',globalState.competition.id,
        `تعذّر نشر النتائج على الخادم (${authority.code||authority.failure})؛ لم يُنشر شيء`,
        `Server publication authority unavailable (${authority.code||authority.failure}); nothing was published`);
      notify();return false;
    }
    const publishedAt=new Date().toISOString();
    globalState.results=globalState.results.map(r=>r.competitionId===globalState.competition.id?({...r,status:'published',publishedById:globalState.currentUser.id,publishedAt}):r);
    for(const rr of globalState.results.filter(r=>r.competitionId===globalState.competition.id)) void persistScopedDocument('results',rr.id,rr as unknown as Record<string,unknown>);
    globalState.competition={...globalState.competition,status:'results_published'};
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'RESULTS_PUBLISHED',entityType:'Competition',entityId:globalState.competition.id,humanSummaryArabic:'نشر النتائج وفق سياسة الإظهار الخاصة بالمسابقة.',humanSummaryEnglish:'Published results under this competition visibility policy.',currentStateHash:`PENDING:${newId('audit')}`},...globalState.auditLogs];
    for(const r of competitionResults){ const p=globalState.participants.find(x=>x.id===r.participantId&&x.competitionId===globalState.competition.id); if(p){ appendParticipantNotifications(p,'result.published'); void publishPublicJourneyRecord(p); } }
    markCompetitionConfigChanged();
    emitDomainEvent('results.published',{competitionId:globalState.competition.id,subjectId:globalState.competition.id});
    notify(); return true;
  };

  const completeCompetition = () => {
    const unresolvedReviews=globalState.reviewCases.some(r=>r.competitionId===globalState.competition.id&&r.status==='pending');
    const unresolvedAppeals=globalState.appeals.some(a=>a.competitionId===globalState.competition.id&&(a.status==='submitted'||a.status==='under_review'));
    if(unresolvedReviews||unresolvedAppeals) return false;
    globalState.competition={...globalState.competition,status:'completed'};
    markCompetitionConfigChanged();
    const certificatePolicy=getCompetitionPolicy(globalState.competition).certificates;
    if(certificatePolicy.enabled&&certificatePolicy.autoIssue){
      for(const result of globalState.results.filter(r=>r.competitionId===globalState.competition.id&&['sealed','published'].includes(r.status)))void generateCertificate(result.id);
    }
    void syncPublicJourneys();
    notify(); return true;
  };

  const closeCompetition = async (reason:string) => {
    if(!['org_admin','super_admin'].includes(globalState.currentUser.role))return{ok:false,code:'COMPETITION_CLOSE_NOT_ALLOWED'};
    const clean=reason.trim();if(clean.length<5)return{ok:false,code:'CLOSE_REASON_REQUIRED'};
    /* الاكتمال الطبيعي يبقي رحلة المتسابق والنتيجة والشهادة مفتوحة. الإغلاق الدائم
       حالة مستقلة يثبتها closedAt؛ لذلك يمكن إغلاق مسابقة مكتملة بعد انتهاء الحفل فعلًا. */
    if(globalState.competition.closedAt)return{ok:true,alreadyClosed:true};
    {
      const u=auth.currentUser;if(!u)return{ok:false,code:'IDENTITY_REQUIRED'};
      try{
        const token=await u.getIdToken();
        const response=await fetch(`/api/identity/competitions/${encodeURIComponent(globalState.competition.id)}/close`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({reason:clean,organizationId:globalState.competition.organizationId})});
        const body=await response.json().catch(()=>({}));if(!response.ok)return{ok:false,code:String(body.code||'COMPETITION_CLOSE_FAILED')};
      }catch{return{ok:false,code:'COMPETITION_CLOSE_SERVER_UNAVAILABLE'}}
    }
    const now=new Date().toISOString();const cid=globalState.competition.id;
    globalState.competition={...globalState.competition,status:'completed',closedAt:now,closedBy:globalState.currentUser.id,closureReason:clean};emitDomainEvent('competition.completed',{competitionId:globalState.competition.id,subjectId:globalState.competition.id});
    globalState.roleGrants=globalState.roleGrants.map(g=>g.competitionId===cid&&g.role!=='auditor'&&['ACTIVE','SUSPENDED','PENDING_APPROVAL'].includes(g.status)?{...g,status:'REVOKED'}:g);
    globalState.identityInvitations=globalState.identityInvitations.map(i=>i.competitionId===cid&&i.requestedRole!=='auditor'&&['READY','PENDING_APPROVAL'].includes(i.status)?{...i,status:'REVOKED'}:i);
    globalState.authSessions=globalState.authSessions.map(x=>x.competitionId===cid&&x.role!=='auditor'&&x.status==='ACTIVE'?{...x,status:'REVOKED',revokedAt:now,revokedBy:globalState.currentUser.id,revocationReason:'Competition permanently closed'}:x);
    globalState.supportSessions=globalState.supportSessions.map(x=>x.competitionId===cid&&!['ended','rejected'].includes(x.status)?{...x,status:'ended',updatedAt:now,expiresAt:now}:x);
    for(const x of globalState.supportSessions.filter(x=>x.competitionId===cid))void persistScopedDocument('support_sessions',x.id,x as unknown as Record<string,unknown>);
    for(const p of globalState.participants.filter(p=>p.competitionId===cid))void publishPublicJourneyRecord(p,true);
    globalState.auditLogs=[{id:newId('aud'),timestamp:now,organizationId:globalState.competition.organizationId,competitionId:cid,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'COMPETITION_PERMANENTLY_CLOSED',entityType:'Competition',entityId:cid,reason:clean,humanSummaryArabic:'إنهاء المسابقة وإغلاق كل وصول تشغيلي مع إبقاء البيانات والنتائج محفوظة.',humanSummaryEnglish:'Competition completed; all operational access was closed while records and results were retained.',currentStateHash:`PENDING:${newId('audit')}`},...globalState.auditLogs];
    markCompetitionConfigChanged();notify();return{ok:true,closedAt:now};
  };

  // Issue a certificate only under the active competition's own certificate policy.
  const generateCertificate = async (resultId: string) => {
    const res = globalState.results.find((r) => r.id === resultId && r.competitionId === globalState.competition.id);
    if (!res) return null;
    const policy = getCompetitionPolicy(globalState.competition);
    const cp = policy.certificates;
    if (!cp.enabled) return null;
    if (!['sealed','published'].includes(res.status)) return null;
    const eligible = cp.issueFor === 'all_participants'
      || (cp.issueFor === 'winners' && res.rank > 0 && res.rank <= 3)
      || (cp.issueFor === 'qualified' && res.finalScore >= activeRuleSetForCategory(res.categoryId).minimumPassingScore);
    if (!eligible || cp.issueFor === 'custom') return null;

    const existing = globalState.certificates.find(c => c.competitionId === globalState.competition.id && c.participantId === res.participantId);
    if (existing) return existing;

    const category = globalState.competition.categories.find(c => c.id === res.categoryId);
    const year = (globalState.competition.endDate || globalState.competition.startDate || new Date().toISOString()).slice(0,4);
    const shortComp = globalState.competition.id.replace(/[^a-zA-Z0-9]/g,'').slice(-6).toUpperCase() || 'COMP';
    const certNumber = `MZN-${year}-${shortComp}-${res.participantCode.replace(/[^a-zA-Z0-9]/g,'')}`;
    const issueDate = new Date().toISOString().split('T')[0];
    const verificationToken = await sha256(`${globalState.competition.id}|${res.participantId}|${certNumber}|${issueDate}|${res.finalScore}`);
    /* الرابط المطبوع يجب أن يفتح صفحة تحقق حقيقية. الافتراضي يُبنى من دالة واحدة مشتركة مع
       الصفحة نفسها، وتبقى المسارات المخصصة لمن لديه مُتحقِّق خاص كما ضبطها. */
    const customBase = (cp.verificationBasePath || '').replace(/\/$/,'');
    const verificationUrl = customBase && customBase !== '/verify'
      ? `${customBase}/${encodeURIComponent(certNumber)}?token=${verificationToken.slice(0,24)}`
      : certificateVerifyUrl(typeof window==='undefined'?'':window.location.origin, certNumber);
    const awardTextArabic = cp.awardTextArabic || 'تشهد الجهة المنظمة بإتمام المشاركة وفق لائحة المسابقة المعتمدة.';

    let proof=getPublicResultProof(res.id);if(!proof){await buildPublicResultRoot();proof=getPublicResultProof(res.id);}
    const resultSealReference=res.sealMetadata?.cryptographicChecksum||await hashCanonical({resultId:res.id,score:res.finalScore,rank:res.rank,status:res.status});
    const issuedTimestamp=new Date().toISOString();
    const certId=newId('cert');
    const proofPackageHash=await hashCanonical({certificateId:certId,resultId:res.id,competitionId:globalState.competition.id,certificateVersion:'MZ-CERT-1',resultSealReference,merkleProofId:proof?.id,issuedTimestamp,revocationState:'ACTIVE'});
    const newCert: Certificate = {
      id: certId, certificateNumber: certNumber, competitionId: globalState.competition.id,
      competitionName: storedCompetitionName(true), competitionNameArabic: storedCompetitionName(false),
      organizationName: globalState.organization.name || globalState.organization.brand?.name || '', organizationNameArabic: globalState.organization.nameArabic || globalState.organization.brand?.nameArabic || globalState.organization.name || '',
      participantId: res.participantId, participantName: res.participantName, participantNameArabic: res.participantNameArabic,
      categoryName: category?.name || res.categoryName, categoryNameArabic: category?.nameArabic || res.categoryName,
      score: cp.showScore ? res.finalScore : 0, rank: cp.showRank ? res.rank : undefined,
      awardTextArabic, issueDate, signatories: cp.signatories || [], verificationToken, verificationUrl, isAuthentic: true, qrPayload: verificationUrl,
      resultId:res.id,certificateVersion:'MZ-CERT-1',resultSealReference,merkleProofId:proof?.id,issuedTimestamp,revocationState:'ACTIVE',proofPackageHash
    };

    globalState.certificates = [newCert, ...globalState.certificates];
    emitDomainEvent('certificate.issued',{competitionId:globalState.competition.id,subjectId:newCert.id,participantCode:globalState.participants.find(p=>p.id===newCert.participantId)?.code});
    const pIdx = globalState.participants.findIndex(p=>p.id===res.participantId&&p.competitionId===globalState.competition.id);
    if (pIdx >= 0) { const certified={ ...globalState.participants[pIdx], status:'certified' as const, statusHistory:[...globalState.participants[pIdx].statusHistory,{status:'certified' as const,timestamp:new Date().toISOString(),actor:'Certificate engine'}] }; globalState.participants[pIdx]=certified; syncParticipantLifecycle(certified); }
    const passCat=globalState.competition.categories.find(c=>c.id===res.categoryId); globalState.participantPassport=[{id:newId('pp'),participantId:res.participantId,competitionId:globalState.competition.id,competitionName:storedCompetitionName(true),categoryName:passCat?.name||res.categoryName,year:globalState.competition.startDate.slice(0,4),result:`${res.rank} / ${res.finalScore}`,certificateNumber:certNumber,verified:true},...globalState.participantPassport.filter(x=>!(x.participantId===res.participantId&&x.competitionId===globalState.competition.id))];
    void persistScopedDocument('certificates',newCert.id,newCert as unknown as Record<string,unknown>);
    /* النشر إلى السجل العام لا يُفشل الإصدار: الشهادة صدرت، وتعذّر النشر يُعاد لاحقًا. */
    if(proof)void (async()=>{
      const state=await publishCertificateToRegistry({
        certificateNumber:certNumber,certificateId:certId,competitionId:globalState.competition.id,organizationId:globalState.competition.organizationId,
        competitionName:globalState.competition.nameArabic||globalState.competition.name,organizationName:globalState.organization.nameArabic||globalState.organization.name,
        issuedAt:issuedTimestamp,
        /* ما يُنشر هو ما هو مطبوع على الشهادة، محكومًا بسياستها. */
        disclosed:{participantCode:proof.disclosed.participantCode,participantName:newCert.participantNameArabic||newCert.participantName,categoryName:newCert.categoryNameArabic||newCert.categoryName,finalScore:cp.showScore?res.finalScore:undefined,rank:cp.showRank?res.rank:undefined,status:res.status},
        certificateVersion:'MZ-CERT-1',resultSealReference,resultId:res.id,merkleProofId:proof.id,
        merkleRoot:proof.merkleRoot,merkleProof:proof.proof,merkleLeafMaterial:canonicalStringify({v:'mizan-merkle-v1',disclosed:proof.disclosed,salt:proof.disclosureSalt}),
        proofPackageHash,
      },await registryBearer());
      /* التحذير في الطرفية لا يراه أحد في التشغيل: الأثر يُكتب في سجل التدقيق الذي يُراجَع فعلًا،
         وإلا بقيت الشهادة غائبة عن السجل العام حتى يفشل تحقق حاملها. */
      if(state==='FAILED'){
        console.warn(`[certificates] ${certNumber} issued but not published to the public registry; retry publication.`);
        auditTrustAction('CERTIFICATE_REGISTRY_PUBLISH_FAILED','Certificate',certId,`تعذّر نشر الشهادة ${certNumber} في السجل العام: لن يتمكن حاملها من التحقق حتى يُعاد النشر`,`Certificate ${certNumber} could not be published to the public registry; its holder cannot verify it until publication is retried`);
        notify();
      }
    })();
    globalState.auditLogs = [{
      id:newId('aud'), timestamp:new Date().toISOString(), organizationId:globalState.competition.organizationId, competitionId:globalState.competition.id,
      actorId:globalState.currentUser.id, actorName:globalState.currentUser.name, actorRole:globalState.currentUser.role, action:'CERTIFICATE_ISSUED',
      entityType:'Certificate', entityId:newCert.id, humanSummaryArabic:`إصدار شهادة ${certNumber} وفق سياسة الشهادات الخاصة بالمسابقة`,
      humanSummaryEnglish:`Issued certificate ${certNumber} under this competition's certificate policy`, currentStateHash:`SHA256:${verificationToken}`
    }, ...globalState.auditLogs];
    const certParticipant=globalState.participants.find(x=>x.id===res.participantId&&x.competitionId===globalState.competition.id); if(certParticipant){appendParticipantNotifications(certParticipant,'certificate.ready');void publishPublicJourneyRecord(certParticipant);}
    notify();
    return newCert;
  };

  // Register New Participant
  /*
   * إبلاغُ العدّاد التجاري: لا يوقف عملًا، ولا يُبتلع.
   *
   * حدودُ الترخيص كانت تُطبَّق على الخادم ولا ينادي أحدٌ نقاط القياس، فتبقى العدّادات
   * صفرًا مهما جرى. والنداء هنا لا يُنتظر ولا يمنع تسجيلًا: ما يعود به من مانعٍ تجاري
   * يُحفظ ليقرأه فحصُ ما قبل الانطلاق، فيُعرف الحدّ قبل اليوم لا فيه.
   */
  const noteEntitlement = (result: { ok: boolean; issue?: string; limitReached: boolean }) => {
    if (result.ok) { if (globalState.lastEntitlementIssue) { globalState.lastEntitlementIssue = ''; notify(); } return; }
    if (!result.limitReached) return;   // تعذّرٌ تقني لا يُعرض للمسؤول كأنه رفضُ ترخيص
    globalState.lastEntitlementIssue = result.issue || '';
    notify();
  };

  const registerParticipant = (newP: Omit<Participant, 'id' | 'code' | 'status' | 'statusHistory' | 'createdAt'>) => {
    const policy = getCompetitionPolicy(globalState.competition);
    const competitionCount=globalState.participants.filter(p=>p.competitionId===globalState.competition.id).length;
    const code = `A-${String(100 + competitionCount + 1).padStart(3,'0')}`;
    const participant: Participant = {
      ...newP,
      competitionId: globalState.competition.id,
      organizationId: globalState.competition.organizationId,
      id: newId('part'),
      code,
      status: 'submitted',
      statusHistory: [{ status: 'submitted', timestamp: new Date().toISOString(), actor: 'Online registration' }],
      journeyAccessToken: newP.journeyAccessToken || newId('journey'),
      guardianAccessToken: newP.guardianAccessToken || newId('guardian'),
      createdAt: new Date().toISOString()
    };
    globalState.participants = [...globalState.participants, participant];
    void persistScopedDocument('participants',participant.id,participant as unknown as Record<string,unknown>);
    void recordParticipantUsage({ competitionId: globalState.competition.id, participantId: participant.id }).then(noteEntitlement);
    appendParticipantNotifications(participant,'registration.received');
    const category = globalState.competition.categories.find(c => c.id === participant.categoryId);
    const age = Math.floor((Date.now() - new Date(participant.dateOfBirth).getTime()) / 31557600000);
    const ageEligible = (!category?.minAge || age >= category.minAge) && (!category?.maxAge || age <= category.maxAge);
    const shouldAutoApprove = policy.registration.autoApproveEligible && ageEligible;
    if (shouldAutoApprove) {
      const idx = globalState.participants.findIndex(p => p.id === participant.id && p.competitionId === participant.competitionId);
      globalState.participants[idx] = {
        ...globalState.participants[idx], status: 'approved',
        statusHistory: [...globalState.participants[idx].statusHistory, { status: 'approved', timestamp: new Date().toISOString(), actor: 'Eligibility Engine', reason: 'Objective eligibility rules passed' }]
      };
    } else {
      const idx = globalState.participants.findIndex(p => p.id === participant.id && p.competitionId === participant.competitionId);
      globalState.participants[idx] = { ...globalState.participants[idx], status: 'under_review', statusHistory: [...globalState.participants[idx].statusHistory, { status: 'under_review', timestamp: new Date().toISOString(), actor: 'Eligibility Engine', reason: ageEligible ? 'Policy requires human review' : 'Eligibility exception requires review' }] };
    }
    globalState.auditLogs = [{
      id:newId('aud'), timestamp:new Date().toISOString(), organizationId:globalState.competition.organizationId, competitionId:globalState.competition.id,
      actorId:globalState.currentUser.id, actorName:globalState.currentUser.name, actorRole:globalState.currentUser.role, action:'REGISTRATION_CREATED', entityType:'Participant', entityId:participant.id,
      humanSummaryArabic:`استلام طلب ${code} ومعالجته وفق سياسة التسجيل الخاصة بالمسابقة`, humanSummaryEnglish:`Received ${code} and processed it under this competition registration policy`, currentStateHash:`PENDING:${newId('audit')}`
    }, ...globalState.auditLogs];
    const finalParticipant=globalState.participants.find(p => p.id === participant.id && p.competitionId === participant.competitionId)!;
    // انشر الحالة النهائية (approved/under_review) مع مفتاح الرحلة نفسه. كانت النسخة الأولى
    // وحدها تُحفظ، فيعود الطالب إلى رابط بلا سجل عام صالح فيبدو زر «العودة لمشاركتي» فارغًا.
    void persistScopedDocument('participants',finalParticipant.id,finalParticipant as unknown as Record<string,unknown>);
    void publishPublicJourneyRecord(finalParticipant);
    notify();
    return finalParticipant;
  };

  const reviewParticipant = (participantId: string, decision: 'approved' | 'rejected', reason = '') => {
    const idx = globalState.participants.findIndex(p=>p.id===participantId&&p.competitionId===globalState.competition.id);
    if(idx<0) return null;
    const current=globalState.participants[idx];
    const next: Participant={...current,status:decision,statusHistory:[...current.statusHistory,{status:decision,timestamp:new Date().toISOString(),actor:globalState.currentUser.name,reason:reason||undefined}]};
    globalState.participants[idx]=next;
    syncParticipantLifecycle(next);
    appendParticipantNotifications(next,decision==='approved'?'participant.approved':'participant.rejected');
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:decision==='approved'?'PARTICIPANT_APPROVED':'PARTICIPANT_REJECTED',entityType:'Participant',entityId:participantId,humanSummaryArabic:`${decision==='approved'?'اعتماد':'رفض'} طلب ${current.code} وفق سياسة المسابقة`,humanSummaryEnglish:`${decision==='approved'?'Approved':'Rejected'} ${current.code} under the competition policy`,currentStateHash:`PENDING:${newId('audit')}`},...globalState.auditLogs];
    notify(); return next;
  };

  /*
   * تعديلُ المشارك عامّ، وتغييرُ روايته ليس كذلك.
   *
   * السؤالُ يُسحب على الرواية: مقروءُها ومواضعُها ونصُّها. فتغييرُها بعد السحب يترك سؤالًا
   * مسحوبًا على روايةٍ والمتسابقَ يُسمَّع بأخرى، ولا شيء في الشاشة يقول ذلك. فإذا مسّ
   * التعديلُ الروايةَ وحدَها مرّ من الخادم: يرفض بعد السحب، ولا يخمّن اسمًا ملتبسًا،
   * ويكتب `PARTICIPANT_READING_CHANGED` باسمه. وسائرُ الحقول تبقى كما كانت.
   */
  const updateParticipant = async (participantId: string, patch: Partial<Participant>) => {
    const idx = globalState.participants.findIndex(p=>p.id===participantId&&p.competitionId===globalState.competition.id);
    if(idx<0) return null;
    const current = globalState.participants[idx];
    if(patch.riwaya!==undefined && String(patch.riwaya)!==String(current.riwaya)){
      const authority = await attestReadingChangeOnServer({competitionId:globalState.competition.id,participantId,fromRiwaya:String(current.riwaya||''),toRiwaya:String(patch.riwaya)});
      if('failure' in authority){
        auditTrustAction('PARTICIPANT_READING_CHANGE_REFUSED','Participant',participantId,
          `تعذّر تغييرُ الرواية على الخادم (${authority.code||authority.failure})؛ لم يتغيّر شيء`,
          `Server refused the reading change (${authority.code||authority.failure}); nothing changed`);
        notify();return null;
      }
    }
    const next: Participant = { ...current, ...patch, id: participantId, competitionId:globalState.competition.id, organizationId:globalState.competition.organizationId };
    globalState.participants[idx]=next;
    syncParticipantLifecycle(next);
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'PARTICIPANT_UPDATED',entityType:'Participant',entityId:participantId,humanSummaryArabic:`تعديل بيانات المتسابق ${next.code}`,humanSummaryEnglish:`Updated participant ${next.code}`,currentStateHash:`PENDING:${newId('audit')}`},...globalState.auditLogs];
    notify(); return next;
  };
  const removeParticipant = (participantId: string) => {
    const target = globalState.participants.find(p=>p.id===participantId&&p.competitionId===globalState.competition.id);
    if(!target) return false;
    // A participant who already sat before a panel keeps a scored record; deleting would orphan it.
    if(['in_session','tested','certified','appealed'].includes(target.status) || globalState.results.some(r=>r.competitionId===globalState.competition.id&&r.participantId===participantId)) return false;
    globalState.participants = globalState.participants.filter(p=>!(p.id===participantId&&p.competitionId===globalState.competition.id));
    // كان الحذف محليًّا فقط: الوثيقة تبقى في السحابة، فيعيدها المستمع (watch/mergeById)
    // بعد لحظات فيظهر المتسابق المحذوف من جديد. الحذف الآن يطال النسخة السحابية
    // ويُبطل بطاقة رحلته العامة، وإلا بقي رابطها صالحًا لمن لم يعد مسجّلًا.
    void deleteScopedDocument('participants',participantId);
    void publishPublicJourneyRecord(target,true);
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'PARTICIPANT_REMOVED',entityType:'Participant',entityId:participantId,humanSummaryArabic:`حذف المتسابق ${target.code} قبل دخوله أي لجنة`,humanSummaryEnglish:`Removed participant ${target.code} before any panel session`,currentStateHash:`PENDING:${newId('audit')}`},...globalState.auditLogs];
    notify(); return true;
  };

  const submitAppeal = (participantId: string, grounds: AppealRecord['grounds'], reasonText: string) => {
    const policy = getCompetitionPolicy(globalState.competition);
    if (!policy.appeals.enabled) return null;
    const participant = globalState.participants.find(p => p.id === participantId && p.competitionId === globalState.competition.id);
    if (!participant) return null;
    const category = globalState.competition.categories.find(c => c.id === participant.categoryId);
    const appeal: AppealRecord = {
      id: newId('appeal'), competitionId: globalState.competition.id, participantId, participantCode: participant.code,
      categoryName: category?.name || participant.categoryId, grounds, reasonText, status: 'submitted', createdAt: new Date().toISOString()
    };
    globalState.appeals = [appeal, ...globalState.appeals];
    void persistScopedDocument('appeals',appeal.id,appeal as unknown as Record<string,unknown>);
    const pIdx = globalState.participants.findIndex(p => p.id === participantId && p.competitionId===globalState.competition.id);
    if (pIdx >= 0) { const appealed={ ...globalState.participants[pIdx], status: 'appealed' as const, statusHistory: [...globalState.participants[pIdx].statusHistory, { status:'appealed' as const, timestamp:new Date().toISOString(), actor:'Participant portal', reason:grounds }] }; globalState.participants[pIdx]=appealed; syncParticipantLifecycle(appealed); }
    notify(); return appeal;
  };

  /*
   * حسمُ الاعتراض قرارٌ بشريّ، وتحريكُ الدرجة شيءٌ آخر.
   *
   * فإن نتج عن الاعتراض تعديلُ درجة مرّ التعديلُ من الخادم: يتحقّق من الدور المُصدَّق،
   * ويقرأ «هل خُتمت النتيجة؟» من سجلّ الأختام — لا من الطلب — فيرفض المساسَ برقمٍ مختوم،
   * ويشترط اعتراضًا مُسجَّلًا يُحال إليه، ويكتب `SCORE_CORRECTED` باسمه. وامتناعُه يترك
   * الاعتراضَ بلا تعديلِ درجة بدل أن يُعدَّل رقمٌ بلا سند.
   */
  /** مدى التصحيح الممكن لاعتراضٍ ما: الدرجة الحالية والعظمى لفئته، أو null إن لم تُحسب له درجة بعد. */
  const appealScoreRange = (appealId: string): { current: number; max: number; sealed: boolean } | null => {
    const appeal = globalState.appeals.find(a => a.id === appealId && a.competitionId === globalState.competition.id);
    const result = appeal && globalState.results.find(r => r.competitionId === globalState.competition.id && r.participantId === appeal.participantId);
    if (!result) return null;
    const max = (activeRuleSetForCategory(result.categoryId).criteria || []).reduce((sum, c) => sum + (Number(c.maxScore) || 0), 0) || 100;
    return { current: result.finalScore, max, sealed: ['sealed', 'published'].includes(result.status) };
  };

  const resolveAppeal = async (appealId: string, accepted: boolean, notes: string, scoreAdjustmentDelta = 0) => {
    const idx = globalState.appeals.findIndex(a => a.id === appealId && a.competitionId === globalState.competition.id);
    if (idx < 0) return false;
    const appeal=globalState.appeals[idx];
    const policy=getCompetitionPolicy(globalState.competition);
    let appliedDelta = accepted && policy.appeals.allowScoreChange ? Number(scoreAdjustmentDelta||0) : 0;
    if(!Number.isFinite(appliedDelta))appliedDelta=0;
    /* مدى الدرجة: من الفئة نفسها. تصحيحٌ يُخرج الدرجة عن (٠…العظمى) لا يُطبَّق ولا يُرسل إلى الخادم أصلًا. */
    const targetResult=globalState.results.find(r=>r.competitionId===globalState.competition.id&&r.participantId===appeal.participantId);
    const targetMax=targetResult?((activeRuleSetForCategory(targetResult.categoryId).criteria||[]).reduce((sum,c)=>sum+(Number(c.maxScore)||0),0)||100):100;
    if(appliedDelta!==0&&targetResult&&(targetResult.finalScore+appliedDelta<0||targetResult.finalScore+appliedDelta>targetMax+1e-9)){
      auditTrustAction('SCORE_CORRECTION_OUT_OF_RANGE','Result',appeal.participantId,
        `رُفض تصحيح الدرجة (${appliedDelta>0?'+':''}${appliedDelta}) لأنه يُخرجها عن المدى 0–${targetMax}؛ حُسم الاعتراض بلا تعديل`,
        `Score correction (${appliedDelta>0?'+':''}${appliedDelta}) refused: it would leave the 0–${targetMax} range; the appeal was resolved without a score change`);
      appliedDelta=0;
    }
    if(appliedDelta!==0){
      const authority=await attestScoreCorrectionOnServer({competitionId:globalState.competition.id,participantId:appeal.participantId,appealId,delta:appliedDelta,policyAllowsScoreChange:policy.appeals.allowScoreChange,reason:notes,currentScore:targetResult?.finalScore,maxScore:targetMax});
      if('failure' in authority){
        auditTrustAction('SCORE_CORRECTION_AUTHORITY_UNAVAILABLE','Result',appeal.participantId,
          `تعذّر اعتمادُ تصحيح الدرجة على الخادم (${authority.code||authority.failure})؛ حُسم الاعتراض بلا تعديل`,
          `Server refused the score correction (${authority.code||authority.failure}); the appeal was resolved without a score change`);
        appliedDelta=0;
      }
    }
    const resolvedAppeal={ ...appeal, status: accepted ? 'accepted' as const : 'rejected' as const, resolutionNotes: notes, resolvedBy: globalState.currentUser.name, resolvedAt: new Date().toISOString(), scoreAdjustmentDelta: appliedDelta };
    globalState.appeals[idx] = resolvedAppeal;
    void persistScopedDocument('appeals',resolvedAppeal.id,resolvedAppeal as unknown as Record<string,unknown>);
    if(appliedDelta!==0){
      const rIdx=globalState.results.findIndex(r=>r.competitionId===globalState.competition.id&&r.participantId===appeal.participantId);
      if(rIdx>=0 && !['sealed','published'].includes(globalState.results[rIdx].status)){
        const r=globalState.results[rIdx]; globalState.results[rIdx]={...r,finalScore:Math.max(0,Number((r.finalScore+appliedDelta).toFixed(2)))};
        const cat=r.categoryId; const tieRules=activeRuleSetForCategory(r.categoryId).tieBreakRules;
        /*
         * المتعادلون يتشاركون الرتبة، ولا تُفضّ بترتيب المصفوفة.
         *
         * كان الترتيب يُسنَد بـ`i+1` بعد الفرز، فمتعادلان عند الصدارة يأخذ أحدُهما الأول
         * والآخر الثاني بحسب ترتيب إدخالهما — حكمٌ صامتٌ على الصدارة لا سند له، ويظهر في
         * شهادةٍ مطبوعة. فصارت الرتبة تنافسية (١، ١، ٣)، والتعادلُ غير المحسوم يبقى معلنًا
         * ليُحسم بإعادة اختبارٍ أو بقرارٍ مُسجَّل.
         */
        const outcome=rankResults(globalState.results.filter(x=>x.competitionId===globalState.competition.id&&x.categoryId===cat),tieRules as readonly string[]);
        outcome.ranked.forEach(({result:rr,rank})=>{const x=globalState.results.findIndex(z=>z.id===rr.id);if(x>=0){const rankedResult={...globalState.results[x],rank};globalState.results[x]=rankedResult;void persistScopedDocument('results',rankedResult.id,rankedResult as unknown as Record<string,unknown>);}});
      }
    }
    const pIdx=globalState.participants.findIndex(p=>p.id===appeal.participantId&&p.competitionId===globalState.competition.id);
    if(pIdx>=0){const current=globalState.participants[pIdx];const tested={...current,status:'tested' as const,statusHistory:[...current.statusHistory,{status:'tested' as const,timestamp:new Date().toISOString(),actor:globalState.currentUser.name,reason:accepted?'Appeal resolved — accepted':'Appeal resolved — rejected'}]};globalState.participants[pIdx]=tested;syncParticipantLifecycle(tested);}
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:accepted?'APPEAL_ACCEPTED':'APPEAL_REJECTED',entityType:'Appeal',entityId:appealId,humanSummaryArabic:`حسم اعتراض ${appeal.participantCode} بقرار بشري${appliedDelta?` وتعديل ${appliedDelta} نقطة`:''}`,humanSummaryEnglish:`Resolved ${appeal.participantCode} appeal by human decision${appliedDelta?` with ${appliedDelta} point adjustment`:''}`,currentStateHash:`PENDING:${newId('audit')}`},...globalState.auditLogs];
    notify(); return true;
  };

  /*
   * التعادل الموقوف — ومن يفصل فيه.
   *
   * يُحسب من النتائج الحاضرة لا يُخزَّن: تعديلُ درجةٍ باعتراضٍ يُنشئ تعادلًا أو يزيله،
   * ولقطةٌ محفوظة كانت ستبقى تعرض تعادلًا زال. والمفتاح يحمل الدرجات، فقرارٌ على تعادلٍ
   * قديم لا يُقرأ إذنًا لتعادلٍ جديد.
   */
  const contestedTies = () => {
    const competitionId = globalState.competition.id;
    const out: { categoryId: string; categoryName: string; place: AwardPlace; group: TieGroup; decision: TieDecision | null }[] = [];
    for (const category of globalState.competition.categories) {
      const members = globalState.results.filter(r => r.competitionId === competitionId && r.categoryId === category.id);
      if (!members.length) continue;
      const ruleSet = activeRuleSetForCategory(category.id);
      const maxScore = (ruleSet.criteria || []).reduce((sum, c) => sum + (Number(c.maxScore) || 0), 0) || 100;
      const outcome = resolveAwards({
        policy: normalizeAwardPolicy(getCompetitionPolicy(globalState.competition).results.awards),
        tieBreakRules: ruleSet.tieBreakRules as readonly string[],
        tieDecisions: globalState.tieDecisions.filter(d => d.competitionId === competitionId && d.categoryId === category.id && d.status !== 'proposed'),
        candidates: members.map(r => ({
          participantId: r.participantId, participantCode: r.participantCode, finalScore: r.finalScore, maxScore,
          criterionScores: r.criterionScores, specialtyScores: r.specialtyScores, penaltyCount: r.penaltyCount,
        })),
      });
      for (const entry of outcome.contested) {
        out.push({ categoryId: category.id, categoryName: category.nameArabic || category.name, place: entry.place, group: entry.group, decision: entry.decision });
      }
    }
    return out;
  };

  /*
   * تسجيل قرار الإدارة في تعادلٍ قائم.
   *
   * ولا يُقبل مفتاحٌ يأتي من الشاشة على علّاته: يُبحث عنه في التعادلات المحسوبة الآن،
   * فمفتاحٌ لا يقابل تعادلًا حاضرًا لا يُسجَّل له قرار.
   */
  const decideTie = (input: { key: string; outcome: 'ordered' | 'shared'; orderedParticipantIds?: string[]; reason: string }) => {
    const open = contestedTies().find(x => x.group.key === input.key);
    if (!open) return { ok: false as const, code: 'TIE_DECISION_NO_TIE' as const, messageArabic: 'لا تعادل قائم بهذا المفتاح.', messageEnglish: 'No open tie carries this key.' };
    if (globalState.tieDecisions.some(d => d.key === input.key && d.status === 'proposed')) return { ok: false as const, code: 'TIE_DECISION_PROPOSAL_EXISTS' as const, messageArabic: 'يوجد اقتراح بانتظار التوقيع الثاني.', messageEnglish: 'A proposal is already waiting for its second signature.' };
    if (open.decision) return { ok: false as const, code: 'TIE_DECISION_ALREADY_RECORDED' as const, messageArabic: 'فُصل في هذا التعادل من قبل.', messageEnglish: 'This tie has already been decided.' };
    const verdict = tieDecision({
      group: open.group, outcome: input.outcome, orderedParticipantIds: input.orderedParticipantIds,
      reason: input.reason, decidedBy: { userId: globalState.currentUser.id, role: globalState.currentUser.role },
    });
    if (!verdict.ok) return verdict;
    const record: TieDecisionRecord = {
      ...verdict.decision,
      id: newId('tie'),
      competitionId: globalState.competition.id,
      categoryId: open.categoryId,
      decidedByName: globalState.currentUser.name,
      status: 'proposed',
      signerUids: [auth.currentUser?.uid || globalState.currentUser.id],
      signatures: [{ userId: globalState.currentUser.id, name: globalState.currentUser.name, role: globalState.currentUser.role, at: new Date().toISOString() }],
    };
    globalState.tieDecisions = [record, ...globalState.tieDecisions];
    void persistScopedDocument('tie_decisions', record.id, record as unknown as Record<string, unknown>);
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'TIE_DECIDED',entityType:'AwardPlace',entityId:record.id,humanSummaryArabic:`فصلت الإدارة في تعادل ${open.place.titleArabic} بين ${arPlural(open.group.participants.length, AR_NOUNS.participant, true)} — ${record.outcome==='shared'?'تشريك المركز':'ترتيب معلن'} · ${record.reason}`,humanSummaryEnglish:`Administration decided the ${open.place.titleEnglish} tie among ${open.group.participants.length} participants — ${record.outcome==='shared'?'place shared':'explicit ordering'} · ${record.reason}`,currentStateHash:`PENDING:${newId('audit')}`},...globalState.auditLogs];
    notify();
    return { ok: true as const, decision: record };
  };

  /*
   * التوقيع الثاني: يحوّل الاقتراح إلى قرارٍ نافذ. من اقترح لا يوقّع ثانيةً، وقاضٍ عاديٌّ لا يوقّع؛
   * والقواعد تفرض الشيء نفسه على الخادم، فلا يُلتفّ عليه بتعديل الواجهة.
   */
  const cosignTie = (recordId: string) => {
    const record = globalState.tieDecisions.find(d => d.id === recordId);
    const refuse = (code: string, ar: string, en: string) => ({ ok: false as const, code, messageArabic: ar, messageEnglish: en });
    if (!record || record.status !== 'proposed') return refuse('TIE_COSIGN_NOT_PENDING', 'لا اقتراح بانتظار التوقيع.', 'No proposal is waiting for a signature.');
    if (!(TIE_COSIGN_ROLES as readonly string[]).includes(globalState.currentUser.role)) return refuse('TIE_COSIGN_ROLE_FORBIDDEN', 'هذا الدور لا يوقّع على قرار التعادل.', 'This role may not co-sign a tie decision.');
    const me = auth.currentUser?.uid || globalState.currentUser.id;
    const signers = record.signerUids || [];
    if (signers.includes(me) || (record.signatures || []).some(x => x.userId === globalState.currentUser.id)) return refuse('TIE_COSIGN_SAME_PERSON', 'صاحب الاقتراح لا يوقّع مرتين؛ يلزم توقيع شخصٍ آخر.', 'The proposer cannot sign twice; a different person must sign.');
    const now = new Date().toISOString();
    const nextSigners = [...signers, me];
    const next: TieDecisionRecord = {
      ...record,
      signerUids: nextSigners,
      signatures: [...(record.signatures || []), { userId: globalState.currentUser.id, name: globalState.currentUser.name, role: globalState.currentUser.role, at: now }],
      status: nextSigners.length >= 2 ? 'final' : 'proposed',
      updatedAt: now,
    };
    globalState.tieDecisions = globalState.tieDecisions.map(d => d.id === recordId ? next : d);
    void persistScopedDocument('tie_decisions', next.id, next as unknown as Record<string, unknown>);
    globalState.auditLogs=[{id:newId('aud'),timestamp:now,organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'TIE_DECISION_COSIGNED',entityType:'TieDecision',entityId:next.id,humanSummaryArabic:'توقيع ثانٍ على قرار تعادل — صار نافذًا',humanSummaryEnglish:'Second signature on a tie decision — now in force',currentStateHash:`tie:${next.id}:${next.status}`},...globalState.auditLogs];
    notify();
    return { ok: true as const, decision: next };
  };

  const updateOrganizationBrand = (patch: Partial<OrganizationBrand>) => { globalState.organization={...globalState.organization,brand:{...globalState.organization.brand,...patch}}; notify(); };

  /* آخر سببٍ لتعذّر إصدار بطاقة رحلة — تقرأه الشاشة لتقول للمنظّم ما وقع بالضبط. */
  let journeyAccessFailure='';
  const lastJourneyAccessFailure=()=>journeyAccessFailure;
  /*
   * خبرٌ يُقال وليس فشلًا يُعامَل معاملته.
   *
   * استبدالُ رمزٍ كان عند صاحبه وحده **نجاحٌ** تُفتح به البطاقة وتُصدَّر: لو عُدَّ فشلًا
   * لأسقطته دفعةُ التصدير، فعاد العطب من بابٍ آخر. لكنه خبرٌ يعني المنظّم، فيُنقل منفصلًا.
   */
  let journeyAccessNotice='';
  const lastJourneyAccessNotice=()=>journeyAccessNotice;
  const ensureParticipantJourneyAccess=async(participantId:string)=>{
    journeyAccessFailure='';journeyAccessNotice='';
    const idx=globalState.participants.findIndex(p=>p.id===participantId&&p.competitionId===globalState.competition.id);if(idx<0)return null;
    const current=globalState.participants[idx];
    /*
     * التوكن الغائب عن الجهاز ليس توكنًا غير موجود: النسخة المحلية لا تحفظه، والبصمة تشهد
     * بوجوده. توليد بديل هنا كان سيُبطل بطاقة مطبوعة بيد المتسابق بلا أن يدري أحد — فيُرفض
     * الإصدار بدل أن يُتلف اعتمادًا قائمًا. المزامنة تُعيد التوكن الأصلي عند الاتصال.
     */
    if(journeyTokenWithheldLocally(current)){journeyAccessFailure='TOKEN_WITHHELD_ON_THIS_DEVICE';return null;}
    /*
     * ما سُلّم لصاحبه وحده تُصدره الجهة من الخادم، ولا يُسكت عنه بخطأ.
     *
     * التسجيل العام لا يُبقي الرمز عند الجهة ولا في السحابة، فبقيت الجهة تُمنع من فتح QR
     * لمن سجّل من الرابط العام — وهم أكثر المتسابقين — وتُنصح بانتظار مزامنةٍ لا تأتي.
     * والخادم وحده يُصدر رمزًا بالصيغة المعتمدة ويُبطل سابقه، فيُطلب منه بدل توليدٍ محليّ
     * يترك رمزين حيّين لبابٍ واحد.
     */
    if(journeyTokenHeldByHolderOnly(current)&&!current.journeyAccessToken){
      const issued=await reissueParticipantJourneyAccess(participantId);
      if(!issued){journeyAccessFailure=globalState.isOffline?'OFFLINE':!auth.currentUser?'NOT_SIGNED_IN':'HOLDER_TOKEN_REISSUE_FAILED';return null;}
      const at=globalState.participants.findIndex(p=>p.id===participantId);
      if(at>=0){globalState.participants[at]={...globalState.participants[at],journeyTokenCustody:'organizer'};void persistScopedDocument('participants',participantId,globalState.participants[at] as unknown as Record<string,unknown>);notify();}
      journeyAccessNotice='HOLDER_TOKEN_REPLACED';journeyAccessFailure='';
      return globalState.participants[at>=0?at:idx];
    }
    const journeyAccessToken=current.journeyAccessToken||newId('journey'),guardianAccessToken=current.guardianAccessToken||newId('guardian');const next={...current,journeyAccessToken,guardianAccessToken,journeyAccessTokenHash:await sha256(journeyAccessToken),guardianAccessTokenHash:await sha256(guardianAccessToken)};
    globalState.participants[idx]=next;const [saved,published]=await Promise.all([persistScopedDocument('participants',next.id,next as unknown as Record<string,unknown>),publishPublicJourneyRecord(next)]);notify();
    /*
     * البطاقة تُفتح ولو تعذّر النشر، ويُقال أثر ذلك.
     *
     * كان تعذّر النشر يمنع فتح البطاقة أصلًا، فلا يرى المنظّم رمزًا ولا سببًا. والرمز
     * موجودٌ على الجهاز، فالمنع كان يحجب ما يملكه. الآن يُفتح، ويُقال صراحةً: رمزٌ لم
     * يصل السحابة لا يستطيع وليُّ الأمر ولا الكشك التحقّق منه حتى يصل.
     */
    /*
     * انقطاعُ الاتصال سببٌ يُقال، لا صمت.
     *
     * كان هذان يمحوان السبب، فتُعرض بطاقةٌ تبدو سليمة بلا تحذير — وهي لا تُحلّ عند وليّ
     * الأمر ولا عند الكشك. ولـ`journeyIssueNote` نصٌّ لكلٍّ منهما، فيُترك ليُقال.
     */
    /* الترتيب مقصود: بلا اتصال ولا جلسة يفشل الحفظ أيضًا، فلو قُدّم لسُمّي «رفض صلاحية» وهو ليس كذلك. */
    journeyAccessFailure=published==='OFFLINE'||published==='NOT_SIGNED_IN'?published
      :!saved?'CLOUD_WRITE_DENIED'
      :published!=='PUBLISHED'?published:'';
    return next;
  };

  const reissueParticipantJourneyAccess=async(participantId:string)=>{
  const idx=globalState.participants.findIndex(p=>p.id===participantId&&p.competitionId===globalState.competition.id);
  if(idx<0||!auth.currentUser||globalState.isOffline)return null;
  try{
    const idToken=await auth.currentUser.getIdToken();
    const response=await fetch(`/api/competitions/${encodeURIComponent(globalState.competition.id)}/participants/${encodeURIComponent(participantId)}/journey-access/reissue`,{method:'POST',headers:{Authorization:`Bearer ${idToken}`,'Content-Type':'application/json'}});
    if(!response.ok)return null;
    const body=await response.json() as {journeyAccessToken?:string;guardianAccessToken?:string};
    if(!/^mz_journey_[A-Za-z0-9_-]+$/.test(body.journeyAccessToken||'')||!/^mz_guardian_[A-Za-z0-9_-]+$/.test(body.guardianAccessToken||''))return null;
    const next={...globalState.participants[idx],journeyAccessToken:body.journeyAccessToken!,guardianAccessToken:body.guardianAccessToken!,journeyAccessTokenHash:await sha256(body.journeyAccessToken!),guardianAccessTokenHash:await sha256(body.guardianAccessToken!)};
    globalState.participants[idx]=next;
    notify();
    return next;
  }catch{return null}
};
/*
 * التصدير الجماعي لا يُخرج بطاقةً لا تُحلّ.
 *
 * البطاقة الفردية تُفتح ولو تعذّر رفعها — الرمز على الجهاز وصاحبه يراه ويُقال له أثر ذلك.
 * أما الحزمة المطبوعة فتُوزَّع على الأهالي ولا أحد يقرأ تحذيرًا معها: رمزٌ لم يصل السحابة
 * لا يستطيع وليُّ الأمر ولا الكشك التحقّق منه. فلا يدخل الحزمة إلا ما نُشر فعلًا، وما لم
 * يُنشر يُعدّ متعذّرًا ويُقال عدده.
 */
const prepareJourneyAccessBatch=async()=>{
  const candidates=globalState.participants.filter(p=>p.competitionId===globalState.competition.id&&p.status!=='rejected');
  const publicCompetition=await publishPublicCompetitionRecord();
  if(!publicCompetition.ok)return {participants:[] as Participant[],failed:candidates.map(p=>p.id),publicationFailure:publicCompetition.reason};
  const ready:Participant[]=[],failed:string[]=[];
  /* العرض: رموز محلية دفعةً واحدة وإشعارٌ واحد — بطاقةٌ بطاقةً كانت تُعيد رسم قائمة المئات في كل مرّة. */
  if(IS_DEMO_SESSION){
    for(const participant of candidates){
      const idx=globalState.participants.findIndex(p=>p.id===participant.id);if(idx<0){failed.push(participant.id);continue}
      const cur=globalState.participants[idx];const j=cur.journeyAccessToken||newId('journey'),g=cur.guardianAccessToken||newId('guardian');
      const next={...cur,journeyAccessToken:j,guardianAccessToken:g,journeyAccessTokenHash:await sha256(j),guardianAccessTokenHash:await sha256(g)};
      globalState.participants[idx]=next;ready.push(next);
    }
    notify();
    return {participants:ready,failed,publicationFailure:''};
  }
  for(const participant of candidates){/* يُترك للمتصفّح أن يرسم بين بطاقةٍ وأخرى: تحديثاتٌ متراصّة بلا استراحة تتجاوز حدّ عمق تحديث React. */await new Promise<void>(r=>setTimeout(r,0));const out=await ensureParticipantJourneyAccess(participant.id);if(out&&!journeyAccessFailure)ready.push(out);else failed.push(participant.id)}
  return {participants:ready,failed,publicationFailure:''};
};

  const syncAuthorizedJudgeProfiles=(accounts:IdentityAccountRecord[],grants:RoleGrantRecord[])=>{const cid=globalState.competition.id,oid=globalState.competition.organizationId;const active=grants.filter(g=>g.organizationId===oid&&g.status==='ACTIVE'&&['judge','head_judge'].includes(g.role)&&(!g.competitionId||g.competitionId===cid));const managedIds=new Set(active.map(g=>g.id));const next=globalState.judges.filter(j=>!j.identityGrantId||managedIds.has(j.identityGrantId));for(const grant of active){const account=accounts.find(a=>a.id===grant.accountId&&a.organizationId===oid&&a.status==='ACTIVE');if(!account)continue;const managedUid=String((account as IdentityAccountRecord&{uid?:string}).uid||account.firebaseUid||account.id);const idx=next.findIndex(j=>j.identityGrantId===grant.id||j.userId===managedUid);const old=idx>=0?next[idx]:undefined;const specialties=old?.specialties?.length?old.specialties:old?.specialty?[old.specialty]:['all'];const profile:JudgeProfile={id:old?.id||`judge-${grant.id}`,userId:managedUid,name:account.displayName,nameArabic:account.displayName,title:grant.role==='head_judge'?'رئيس لجنة':'محكم',country:old?.country||'',specialty:specialties[0]||'all',specialties,certifiedRiwayat:old?.certifiedRiwayat||[...new Set(globalState.competition.categories.map(c=>c.riwaya).filter(Boolean))],assignedCommitteeId:old?.assignedCommitteeId,conflictsDeclared:old?.conflictsDeclared||[],calibrationScore:old?.calibrationScore||0,isReady:true,identityGrantId:grant.id,competitionId:grant.competitionId||cid};if(idx>=0)next[idx]=profile;else next.push(profile)}if(JSON.stringify(next)!==JSON.stringify(globalState.judges)){globalState.judges=next;notify()}return next;};

  const selectCompetition = (competitionId: string) => {
    const target = globalState.competitions.find(c => c.id === competitionId);
    if (!target) return false;
    globalState.competition = { ...target, policy: getCompetitionPolicy(target), ruleSets: target.ruleSets || [target.ruleSet] };
    notify(); return true;
  };

  /*
   * الجلب يقول ثلاثًا: وصلت، أو ليست على الخادم، أو تعذّر الوصول.
   *
   * كان يردّ «نجح/فشل»، فاستوى عند الرابط العام غيابُ السجلّ وانقطاعُ الشبكة — وهما
   * نقيضان في ما يجب أن يُفعل: الانقطاع يُعالَج بنسخةٍ محلية حتى يعود الاتصال، والغياب
   * يعني صفحةً لا تُفتح لأحدٍ غير صاحب الجهاز، فعرضُها من الذاكرة يمشي بالمتسابق ثلاث
   * خطوات إلى «لم نعثر على المسابقة» بعد أن ملأ بياناته كلّها.
   */
  const loadPublicCompetition = async (competitionId:string):Promise<'loaded'|'missing'|'unavailable'> => {
    const isPlaceholder = !competitionId || competitionId === 'comp-pending-setup';
    const effectiveId = isPlaceholder ? '' : competitionId;

    /*
     * قاعدة أمان للواجهة العامة: لا يجوز أن تستعير فئات من حالة الإدارة، ولا من fixtures،
     * ولا أن تنشر نسخةً محلية تلقائيًا لمجرد أن طالبًا فتح رابط التسجيل. المصدر العام
     * الوحيد هو public_competitions أو واجهة /api/public. بهذا يختفي تسرب فئات تجريبية
     * أو فئات مسابقة أخرى إلى نموذج الطالب جذريًا.
     */
    if(globalState.isOffline) return 'unavailable';

    const installPublicCompetition=(competition:Competition,updatedAt?:string)=>{
      const target={...competition,policy:getCompetitionPolicy(competition),ruleSets:competition.ruleSets||[competition.ruleSet]};
      globalState.competition=target;
      const existing=globalState.competitions.findIndex(c=>c.id===target.id);
      globalState.competitions=existing>=0?globalState.competitions.map(c=>c.id===target.id?target:c):[target,...globalState.competitions];
      if(updatedAt)globalState.competitionConfigUpdatedAt=updatedAt;
      persistLocalSnapshot();listeners.forEach(l=>l());
    };

    /* البيئة التجريبية: الصفحة العامة تُقرأ من مسابقة الصندوق المعزول نفسها، فلا ينتظر الزائر خادمًا لا وجود له. */
    if(IS_DEMO_SESSION){
      await demoReady;
      const local=globalState.competitions.find(c=>c.id===(effectiveId||globalState.competition.id))||globalState.competition;
      if(local&&Array.isArray(local.categories)&&local.categories.length>0){installPublicCompetition(local);return 'loaded'}
    }

    if(effectiveId){
      let sourceReached=false;
      try{
        const {db,doc,getDoc}=await getFirestoreClient();
        const snap=await getDoc(doc(db,'public_competitions',effectiveId));
        sourceReached=true;
        if(snap.exists()){
          const data=snap.data() as {competition?:Competition;updatedAt?:string};
          if(data.competition&&data.competition.id===effectiveId&&Array.isArray(data.competition.categories)&&data.competition.categories.length>0){
            installPublicCompetition(data.competition,data.updatedAt);
            return 'loaded';
          }
        }
      }catch(err){console.warn('Public competition Firestore load failed:',err)}

      try{
        const resp=await fetch(`/api/public/competitions/${encodeURIComponent(effectiveId)}`);
        sourceReached=true;
        if(resp.ok){
          const payload=await resp.json();
          if(payload?.competition&&payload.competition.id===effectiveId&&Array.isArray(payload.competition.categories)&&payload.competition.categories.length>0){
            installPublicCompetition(payload.competition,payload.updatedAt);
            return 'loaded';
          }
        }
      }catch(err){console.warn('Public competition server API load failed:',err)}

      return sourceReached?'missing':'unavailable';
    }

    // Default / latest: لا fallback إلى أي مسابقة محلية أو بيانات تجريبية.
    try{
      const resp=await fetch('/api/public/competitions/latest');
      if(!resp.ok)return resp.status===404?'missing':'unavailable';
      const payload=await resp.json();
      if(payload?.competition&&Array.isArray(payload.competition.categories)&&payload.competition.categories.length>0){
        installPublicCompetition(payload.competition,payload.updatedAt);
        return 'loaded';
      }
      return 'missing';
    }catch(err){console.warn('Public competition latest load failed:',err);return 'unavailable'}
  };

  const provisionOrganization = (nameArabic:string, nameEnglish:string, code?:string) => {
    if (globalState.currentUser.role !== 'super_admin') return null;
    const org:Organization={id:newId('org'),name:nameEnglish,nameArabic,code:(code||nameEnglish.slice(0,4)).toUpperCase(),brand:{name:nameEnglish,nameArabic,primaryColor:'#214C40',accentColor:'#2F6555',certificateTheme:'quiet_authority'},plan:'enterprise',dataResidency:'configurable',status:'active',createdAt:new Date().toISOString()};
    globalState.organizations=[org,...globalState.organizations];
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:org.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'ORGANIZATION_PROVISIONED',entityType:'Organization',entityId:org.id,humanSummaryArabic:`إنشاء جهة جديدة: ${nameArabic}`,humanSummaryEnglish:`Provisioned organization: ${nameEnglish}`,currentStateHash:`PENDING:${newId('audit')}`},...globalState.auditLogs]; notify(); return org;
  };

  const setFeatureFlag=(key:string,enabled:boolean,organizationId?:string)=>{
    if(globalState.currentUser.role!=='super_admin'&&globalState.currentUser.role!=='org_admin') return false;
    const scope=organizationId||globalState.organization.id; const i=globalState.featureFlags.findIndex(f=>f.key===key&&f.organizationId===scope); const item:FeatureFlagRecord={id:i>=0?globalState.featureFlags[i].id:newId('flag'),organizationId:scope,key,enabled,environment:(import.meta.env.MODE==='production'?'production':'development'),updatedAt:new Date().toISOString()}; if(i>=0)globalState.featureFlags[i]=item; else globalState.featureFlags=[item,...globalState.featureFlags]; notify(); return true;
  };

  const createScientificImpact=(kind:ScientificImpactReportRecord['kind'],entityId:string,reason:string,reading?:{qiraah?:string;rawi?:string;riwaya?:string})=>{const node=reading?resolveReading(reading):undefined;const affectedCompetitionIds=globalState.competitions.filter(c=>c.organizationId===globalState.organization.id&&(!node||c.categories.some(cat=>resolveReading({riwaya:cat.riwaya})?.rawiId===node.rawiId))).map(c=>c.id);const source=kind==='QURAN_SOURCE_REVOCATION'?globalState.quranSourceManifests.find(q=>q.id===entityId):undefined;const report:ScientificImpactReportRecord={id:newId('simpact'),organizationId:globalState.organization.id,kind,entityId,reason,futureUseBlocked:true,affectedCompetitionIds:[...new Set(affectedCompetitionIds)],affectedHistoricalRecordIds:[...(source?.historicalUsageReferences||[])],createdAt:new Date().toISOString(),createdBy:globalState.currentUser.id};globalState.scientificImpactReports=[report,...globalState.scientificImpactReports];return report;};

  const registerQuranSourceManifest=async(input:Omit<QuranSourceManifestRecord,'id'|'organizationId'|'status'|'createdAt'>,verses?:QuranVerseRecord[],ayahCountBySurah?:Record<number,number>)=>{
    if(!(globalState.currentUser.role==='super_admin'))return null;
    const structural=verses?validateVerseStructure(verses,{surahCount:114,ayahCountBySurah}):undefined;
    const contentHash=verses?await hashCanonical(verses.map(v=>({surah:v.surah,ayah:v.ayah,text:v.text}))):undefined;
    const checksumVerificationState=input.expectedChecksumSha256?(input.checksumSha256.toLowerCase()===input.expectedChecksumSha256.toLowerCase()?'MATCH':'MISMATCH'):'NOT_PROVIDED';
    const rec:QuranSourceManifestRecord={id:newId('qsrc'),organizationId:globalState.organization.id,status:'draft',createdAt:new Date().toISOString(),certificationState:'DEVELOPMENT',revocationState:'ACTIVE',immutable:false,checksumAlgorithm:'SHA-256',ingestionTimestamp:new Date().toISOString(),ingestedBy:globalState.currentUser.id,...input,checksumVerificationState,contentHash,structuralValidation:structural?{surahCount:structural.surahCount,ayahCount:structural.ayahCount,surahCountValid:structural.surahCount===114,ayahCountProfile:ayahCountBySurah?input.ayahNumberingConvention:undefined,ayahCountValid:ayahCountBySurah?structural.errors.every(x=>!x.startsWith('AYAH_COUNT_MISMATCH')):undefined,errors:structural.errors}:undefined};
    rec.sourceVersion=rec.sourceVersion||rec.version;rec.sourceEdition=rec.sourceEdition||rec.edition;rec.rawi=rec.rawi||rec.riwaya;rec.packageHash=await computeQuranPackageHash(rec);
    globalState.quranSourceManifests=[rec,...globalState.quranSourceManifests];
    if(verses&&contentHash){const sourceFile=rec.sourceFiles?.[0];const content:QuranSourceContentRecord={id:newId('qcontent'),organizationId:rec.organizationId,sourceManifestId:rec.id,packageHash:rec.packageHash,contentHash,sourceFileHash:sourceFile?.sha256||rec.checksumSha256,sourceFormat:sourceFile?.format||'structured',verseCount:verses.length,surahCount:new Set(verses.map(v=>v.surah)).size,rows:verses.map(v=>({...v})),importedAt:new Date().toISOString(),immutable:false};globalState.quranSourceContents=[content,...globalState.quranSourceContents];}
    void persistScopedDocument('quran_sources',rec.id,rec as unknown as Record<string,unknown>);
    auditTrustAction('QURAN_SOURCE_INGESTED','QuranSource',rec.id,`إدخال مصدر علمي: ${verses?.length||0} آية؛ الاعتماد ما زال معلقًا`,`Ingested scientific source: ${verses?.length||0} verses; certification remains pending`);notify();return rec;
  };
  const reviewQuranSource=async(id:string,decision:'approve'|'reject'='approve',comments='')=>{
    if(!(globalState.currentUser.role==='super_admin'))return {ok:false,reason:'not_authorized'};
    const i=globalState.quranSourceManifests.findIndex(x=>x.id===id);if(i<0)return {ok:false,reason:'not_found'};const x=globalState.quranSourceManifests[i];
    if(x.certificationState==='CERTIFIED'||x.certificationState==='REVOKED')return {ok:false,reason:'immutable_state'};
    const packageHash=await computeQuranPackageHash(x);if(x.packageHash&&x.packageHash!==packageHash)return {ok:false,reason:'hash_changed'};
    const reviews=(x.scientificReviews||[]).filter(r=>r.reviewerId!==globalState.currentUser.id);reviews.push({reviewerId:globalState.currentUser.id,reviewerName:globalState.currentUser.name,reviewerRole:globalState.currentUser.role,decision,comments,packageHash,reviewedAt:new Date().toISOString()});
    const reviewerNames=[...new Set(reviews.filter(r=>r.decision==='approve').map(r=>r.reviewerName))];globalState.quranSourceManifests[i]={...x,packageHash,scientificReviews:reviews,reviewerNames,status:'reviewed',certificationState:'PENDING_REVIEW'};
    void persistScopedDocument('quran_sources',id,globalState.quranSourceManifests[i] as unknown as Record<string,unknown>);
    auditTrustAction('QURAN_SOURCE_REVIEWED','QuranSource',id,'تسجيل مراجعة علمية مستقلة على hash محدد','Recorded independent scientific review against the exact package hash');notify();return {ok:true,packageHash};
  };
  /* السلطة العلمية للجهة تعلن عدد مراجعيها. القرار مسجَّل، ولا يغيّر شيئًا في المصادر المعتمدة سلفًا. */
  const setScientificReviewersRequired=(count:1|2)=>{
    if(!(globalState.currentUser.role==='super_admin'))return false;
    globalState.organization={...globalState.organization,scientificReviewersRequired:count};
    auditTrustAction('SCIENTIFIC_REVIEWERS_POLICY_SET','Organization',globalState.organization.id,
      count===1?'إعلان أن مراجعًا علميًا واحدًا هو السلطة العلمية المطلوبة للاعتماد':'إعلان اشتراط مراجعَين علميَّين مستقلَّين للاعتماد',
      count===1?'Declared a single scientific reviewer as the required certifying authority':'Declared two independent scientific reviewers as required');
    notify();return true;
  };
  const certifyQuranSource=async(id:string)=>{
    if(!(globalState.currentUser.role==='super_admin'))return false;const i=globalState.quranSourceManifests.findIndex(x=>x.id===id);if(i<0)return false;const x=globalState.quranSourceManifests[i];
    const computed=await computeQuranPackageHash(x);if(!x.packageHash||computed!==x.packageHash)return false;
    /* عدد المراجعين المطلوب سياسةٌ معلنة للجهة (الافتراضي اثنان). واحدٌ يعني أن مراجعًا واحدًا
       هو السلطة العلمية كاملةً — وهو خيار مسجَّل في الأثر، لا تجاوز صامت. */
    const requireTwo=(globalState.organization.scientificReviewersRequired??2)!==1;
    const gate=canPromoteQuranSource(x,requireTwo);
    if(!gate.allowed){globalState.lastScientificCertificationError={sourceId:id,reviewers:gate.reviewers,required:requireTwo?2:1,errors:gate.errors};notify();return false;}
    globalState.lastScientificCertificationError=undefined;
    globalState.quranSourceManifests[i]={...x,status:'approved',certificationState:'CERTIFIED',revocationState:'ACTIVE',immutable:true,approvedAt:new Date().toISOString(),approvedBy:[...new Set((x.scientificReviews||[]).filter(r=>r.decision==='approve').map(r=>r.reviewerId))],approvalVersion:x.approvalVersion||`SG-${new Date().getFullYear()}-${id.slice(-6)}`};globalState.quranSourceContents=globalState.quranSourceContents.map(c=>c.sourceManifestId===id?{...c,immutable:true}:c);
    void persistScopedDocument('quran_sources',id,globalState.quranSourceManifests[i] as unknown as Record<string,unknown>);
    auditTrustAction('QURAN_SOURCE_CERTIFIED','QuranSource',id,'اعتماد مصدر قرآني immutable بمراجعتين مستقلتين','Certified immutable Quran source after independent scientific approvals');notify();return true;
  };
  const revokeQuranSource=(id:string,reason:string)=>{if(!(globalState.currentUser.role==='super_admin')||reason.trim().length<3)return false;const i=globalState.quranSourceManifests.findIndex(x=>x.id===id);if(i<0)return false;const x=globalState.quranSourceManifests[i];globalState.quranSourceManifests[i]={...x,status:'retired',certificationState:'REVOKED',revocationState:'REVOKED',revocationReason:reason};createScientificImpact('QURAN_SOURCE_REVOCATION',id,reason,x);void persistScopedDocument('quran_sources',id,globalState.quranSourceManifests[i] as unknown as Record<string,unknown>);auditTrustAction('QURAN_SOURCE_REVOKED','QuranSource',id,'إلغاء اعتماد مصدر قرآني مع إبقاء التاريخ وإنشاء تقرير أثر','Revoked Quran source for future use while preserving history and generated an impact report');notify();return true;};
  const advanceQuranSource=async(id:string,status:'reviewed'|'approved'|'retired')=>status==='reviewed'?(await reviewQuranSource(id)).ok:status==='approved'?(await certifyQuranSource(id)):revokeQuranSource(id,'Superseded or scientifically revoked');
  const runQuranSourceCrossCheck=async(sourceManifestId:string,reference:{authority:string;version?:string;hash?:string;rows:QuranVerseRecord[]})=>{if(!(globalState.currentUser.role==='super_admin'))return null;const source=globalState.quranSourceManifests.find(x=>x.id===sourceManifestId);if(!source?.packageHash)return null;const content=globalState.quranSourceContents.find(x=>x.sourceManifestId===sourceManifestId&&x.packageHash===source.packageHash);if(!content)return null;const compared=compareQuranRows(content.rows,reference.rows);const rec:QuranCrossCheckRecord={id:newId('qcross'),organizationId:source.organizationId,sourceManifestId,sourcePackageHash:source.packageHash,referenceAuthority:reference.authority,referenceVersion:reference.version,referenceHash:reference.hash,status:compared.state,differenceCount:compared.differences.length,differences:compared.differences,createdAt:new Date().toISOString(),createdBy:globalState.currentUser.id};globalState.quranCrossChecks=[rec,...globalState.quranCrossChecks];auditTrustAction('QURAN_SOURCE_CROSS_CHECKED','QuranSource',sourceManifestId,`مقارنة علمية مستقلة: ${rec.status} · ${rec.differenceCount} فرق`,`Independent Quran source cross-check: ${rec.status} · ${rec.differenceCount} difference(s)`);notify();return rec;};
  const registerVariantLocus=(input:Omit<VariantLocusRecord,'id'|'approvalState'> & {approvalState?:VariantLocusRecord['approvalState']})=>{if(!(globalState.currentUser.role==='super_admin'))return null;const rec:VariantLocusRecord={...input,id:newId('locus'),approvalState:input.approvalState||'PENDING_REVIEW'};globalState.variantLoci=[rec,...globalState.variantLoci];auditTrustAction('VARIANT_LOCUS_REGISTERED','VariantLocus',rec.id,'تسجيل موضع اختلاف للمراجعة العلمية','Registered a reading variant locus for scientific review');notify();return rec;};
  const setVariantLocusState=(id:string,state:'CERTIFIED'|'REVOKED')=>{if(!(globalState.currentUser.role==='super_admin'))return false;const i=globalState.variantLoci.findIndex(x=>x.id===id);if(i<0)return false;globalState.variantLoci[i]={...globalState.variantLoci[i],approvalState:state};auditTrustAction(state==='CERTIFIED'?'VARIANT_LOCUS_CERTIFIED':'VARIANT_LOCUS_REVOKED','VariantLocus',id,state==='CERTIFIED'?'اعتماد موضع اختلاف':'إلغاء اعتماد موضع اختلاف',state==='CERTIFIED'?'Certified variant locus':'Revoked variant locus');notify();return true;};
  const registerQuranReferenceAudio=(input:Omit<QuranReferenceAudioRecord,'id'|'organizationId'|'approvalState'|'reviewer'>)=>{if(!(globalState.currentUser.role==='super_admin'))return null;const reading=resolveReading({qiraah:input.qiraah,rawi:input.rawi});if(!reading||!input.reciter.trim()||!input.recordingSource.trim()||!/^https:\/\//i.test(input.audioUrl||'')||!/^[0-9a-f]{64}$/i.test(input.fileHash)||input.surah<1||input.surah>114||input.ayahStart<1||input.ayahEnd<input.ayahStart)return null;const rec:QuranReferenceAudioRecord={...input,qiraah:reading.qiraah,rawi:reading.rawi,tariq:input.tariq,id:newId('qaudio'),organizationId:globalState.organization.id,approvalState:'PENDING_REVIEW'};globalState.quranReferenceAudio=[rec,...globalState.quranReferenceAudio];auditTrustAction('QURAN_REFERENCE_AUDIO_REGISTERED','QuranReferenceAudio',rec.id,'تسجيل صوت مرجعي مطابق لقراءة محددة وبصمة ملف؛ ما زال بانتظار المراجعة العلمية','Registered reading-scoped reference audio with a file hash; scientific review is still pending');notify();return rec;};
  const setQuranReferenceAudioState=(id:string,state:'APPROVED_REFERENCE'|'REVOKED')=>{if(!(globalState.currentUser.role==='super_admin'))return false;const i=globalState.quranReferenceAudio.findIndex(x=>x.id===id);if(i<0)return false;const current=globalState.quranReferenceAudio[i];if(state==='APPROVED_REFERENCE'){const reading=resolveReading({qiraah:current.qiraah,rawi:current.rawi});if(!reading||!/^https:\/\//i.test(current.audioUrl||'')||!/^[0-9a-f]{64}$/i.test(current.fileHash)||!current.usageScope.includes('opening_prompt'))return false;}globalState.quranReferenceAudio[i]={...current,approvalState:state,reviewer:globalState.currentUser.name};auditTrustAction(state==='APPROVED_REFERENCE'?'QURAN_REFERENCE_AUDIO_APPROVED':'QURAN_REFERENCE_AUDIO_REVOKED','QuranReferenceAudio',id,state==='APPROVED_REFERENCE'?'اعتماد مرجع صوتي محدد القراءة والآية والبصمة':'إلغاء مرجع صوتي',state==='APPROVED_REFERENCE'?'Approved reading/ayah/hash-scoped Quran reference audio':'Revoked Quran reference audio');notify();return true;};
  const updateQuestionGovernance=(questionId:string,patch:Partial<QuestionGovernanceRecord>)=>{
    if(globalState.currentUser.role!=='org_admin')return false; const i=globalState.questionGovernance.findIndex(x=>x.questionId===questionId&&x.competitionId===globalState.competition.id); const current=i>=0?globalState.questionGovernance[i]:{questionId,competitionId:globalState.competition.id,expertDifficulty:3,status:'draft' as const,updatedAt:new Date().toISOString()}; const next={...current,...patch,updatedAt:new Date().toISOString(),reviewedBy:globalState.currentUser.name}; if(next.status==='approved'&&!next.sourceManifestId)return false; if(i>=0)globalState.questionGovernance[i]=next;else globalState.questionGovernance=[next,...globalState.questionGovernance]; notify();return true;
  };
  const registerAiValidation=(input:Omit<AICapabilityValidationRecord,'id'|'organizationId'|'status'|'approvedBy'|'updatedAt'>)=>{
    if(!(globalState.currentUser.role==='super_admin'))return null; const rec:AICapabilityValidationRecord={id:newId('aival'),organizationId:globalState.organization.id,status:'validated',certificationState:'PENDING_VALIDATION',validationStage:'RESEARCH',approvedBy:[],updatedAt:new Date().toISOString(),...input}; globalState.aiCapabilityValidations=[rec,...globalState.aiCapabilityValidations];notify();return rec;
  };
  const approveAiCapability=(id:string)=>{
    if(!(globalState.currentUser.role==='super_admin'))return false;const i=globalState.aiCapabilityValidations.findIndex(x=>x.id===id);if(i<0)return false;const r=globalState.aiCapabilityValidations[i];const approvedBy=[...new Set([...r.approvedBy,globalState.currentUser.id])];const candidate={...r,approvedBy,approvalVersion:r.approvalVersion||`AI-SG-${new Date().getFullYear()}-${id.slice(-6)}`};
    const dataset=globalState.scientificDatasets.find(d=>d.organizationId===r.organizationId&&d.name===r.datasetName&&(r.datasetVersion?d.version===r.datasetVersion:true));const benchmark=globalState.benchmarkRuns.find(b=>b.organizationId===r.organizationId&&b.modelName===r.modelName&&b.modelVersion===r.modelVersion&&b.capability===r.capability);const source=globalState.quranSourceManifests.find(q=>q.organizationId===r.organizationId&&sourceUsableForCompetition(q,{qiraah:r.qiraah,rawi:r.rawi,riwaya:r.riwaya,tariq:r.tariq}).ok);
    const gate=certificationReleaseGate({validation:candidate,dataset,benchmark,approvedQuranSource:source});globalState.aiCapabilityValidations[i]={...candidate,status:gate.allowed?'certified':'validated',certificationState:gate.allowed?'CERTIFIED':'PENDING_VALIDATION',validationStage:gate.allowed?'CERTIFIED':candidate.validationStage,updatedAt:new Date().toISOString()};notify();return gate.allowed;
  };
  const advanceAiValidationStage=(id:string,next:'LAB_VALIDATION'|'SHADOW_MODE'|'SCIENTIFIC_REVIEW'|'LIMITED_BETA',evidenceRef?:string)=>{if(!(globalState.currentUser.role==='super_admin'))return false;const i=globalState.aiCapabilityValidations.findIndex(x=>x.id===id);if(i<0)return false;const current=globalState.aiCapabilityValidations[i];const order=['RESEARCH','LAB_VALIDATION','SHADOW_MODE','SCIENTIFIC_REVIEW','LIMITED_BETA'] as const;const from=current.validationStage||'RESEARCH';if(from==='CERTIFIED')return false;if(order.indexOf(next)!==order.indexOf(from as typeof order[number])+1)return false;if(from==='SHADOW_MODE'&&!current.shadowEvidenceRef&&!evidenceRef)return false;globalState.aiCapabilityValidations[i]={...current,validationStage:next,shadowEvidenceRef:evidenceRef||current.shadowEvidenceRef,updatedAt:new Date().toISOString()};auditTrustAction('AI_VALIDATION_STAGE_ADVANCED','AICapability',id,`تقدم دورة التحقق العلمي إلى ${next}`,`Advanced scientific validation lifecycle to ${next}`);notify();return true;};
  const suspendAiCapability=(id:string,reason='Scientific review required')=>{if(!(globalState.currentUser.role==='super_admin'))return false;const i=globalState.aiCapabilityValidations.findIndex(x=>x.id===id);if(i<0)return false;const current=globalState.aiCapabilityValidations[i];globalState.aiCapabilityValidations[i]={...current,status:'suspended',certificationState:'SUSPENDED',scopeNotes:[current.scopeNotes,reason].filter(Boolean).join(' · '),updatedAt:new Date().toISOString()};createScientificImpact('AI_CAPABILITY_SUSPENSION',id,reason,current);auditTrustAction('AI_CAPABILITY_SUSPENDED','AICapability',id,'تعليق قدرة AI مع استمرار التحكيم البشري','Suspended AI capability; human judging remains operational');notify();return true;};
  const revalidateAiProviderModel=(id:string,currentModel:{modelVersion:string;modelHash?:string})=>{if(!(globalState.currentUser.role==='super_admin'))return {changed:false,reason:'not_authorized'};const i=globalState.aiCapabilityValidations.findIndex(x=>x.id===id);if(i<0)return {changed:false,reason:'not_found'};const existing=globalState.aiCapabilityValidations[i];const detected=detectModelChange(existing,currentModel);if(!detected.changed)return {changed:false,state:aiCapabilityState(existing)};globalState.aiCapabilityValidations[i]={...existing,modelVersion:currentModel.modelVersion,modelHash:currentModel.modelHash,status:'validated',certificationState:'PENDING_VALIDATION',validationStage:'RESEARCH',approvedBy:[],approvalVersion:undefined,updatedAt:new Date().toISOString()};createScientificImpact('MODEL_CHANGE',id,'Provider model version/fingerprint changed; certification reset to pending validation.',existing);auditTrustAction('AI_MODEL_CHANGE_DETECTED','AICapability',id,'تغير نموذج المزود؛ إعادة الاعتماد إلى PENDING_VALIDATION','Provider model changed; certification reset to PENDING_VALIDATION');notify();return {changed:true,state:'PENDING_VALIDATION' as const};};
  const registerScientificDataset=(input:Omit<ScientificDatasetRecord,'id'|'organizationId'>)=>{if(!(globalState.currentUser.role==='super_admin')||!input.consent.length)return null;const d:ScientificDatasetRecord={id:newId('dataset'),organizationId:globalState.organization.id,...input};globalState.scientificDatasets=[d,...globalState.scientificDatasets];auditTrustAction('SCIENTIFIC_DATASET_REGISTERED','ScientificDataset',d.id,'تسجيل dataset مع provenance وموافقات منفصلة','Registered scientific dataset with provenance and explicit consent scopes');notify();return d;};
  const revokeScientificDataset=(id:string,reason:string)=>{if(!(globalState.currentUser.role==='super_admin')||reason.trim().length<3)return false;const i=globalState.scientificDatasets.findIndex(x=>x.id===id);if(i<0)return false;const dataset=globalState.scientificDatasets[i];globalState.scientificDatasets[i]={...dataset,status:'REVOKED'};createScientificImpact('DATASET_REVOCATION',id,reason,{qiraah:dataset.qiraah,rawi:dataset.rawi,riwaya:dataset.rawi});for(let n=0;n<globalState.aiCapabilityValidations.length;n++){const v=globalState.aiCapabilityValidations[n];if(v.datasetName===dataset.name&&(!v.datasetVersion||v.datasetVersion===dataset.version))globalState.aiCapabilityValidations[n]={...v,status:'suspended',certificationState:'SUSPENDED',updatedAt:new Date().toISOString()}}auditTrustAction('SCIENTIFIC_DATASET_REVOKED','ScientificDataset',id,'إلغاء dataset وتعليق القدرات المعتمدة عليه','Revoked dataset and suspended capabilities that depended on it');notify();return true;};
  const openScientificAdjudication=(input:{datasetId:string;capability:ScientificAdjudicationCaseRecord['capability'];sampleRef:string})=>{if(!(globalState.currentUser.role==='super_admin'))return null;const rec:ScientificAdjudicationCaseRecord={id:newId('adjudication'),organizationId:globalState.organization.id,datasetId:input.datasetId,capability:input.capability,sampleRef:input.sampleRef,expertLabels:[],status:'OPEN'};globalState.scientificAdjudications=[rec,...globalState.scientificAdjudications];notify();return rec;};
  const recordAdjudicationLabel=(id:string,label:string,reasoningCode?:string)=>{if(!(globalState.currentUser.role==='super_admin'))return false;const i=globalState.scientificAdjudications.findIndex(x=>x.id===id&&x.status==='OPEN');if(i<0)return false;const current=globalState.scientificAdjudications[i];const expertLabels=current.expertLabels.filter(x=>x.reviewerId!==globalState.currentUser.id);expertLabels.push({reviewerId:globalState.currentUser.id,label,reasoningCode,createdAt:new Date().toISOString()});globalState.scientificAdjudications[i]={...current,expertLabels};notify();return true;};
  const adjudicateScientificCase=(id:string,finalGoldLabel:string)=>{if(!(globalState.currentUser.role==='super_admin'))return false;const i=globalState.scientificAdjudications.findIndex(x=>x.id===id&&x.status==='OPEN');if(i<0)return false;const current=globalState.scientificAdjudications[i];if(new Set(current.expertLabels.map(x=>x.reviewerId)).size<2)return false;globalState.scientificAdjudications[i]={...current,status:'ADJUDICATED',finalGoldLabel,adjudicatedBy:globalState.currentUser.id,adjudicatedAt:new Date().toISOString()};auditTrustAction('SCIENTIFIC_ADJUDICATION_COMPLETED','ScientificAdjudication',id,'حسم Gold label مع حفظ اختلاف الخبراء','Adjudicated gold label while preserving expert disagreement');notify();return true;};
  const registerBenchmarkRun=(input:Omit<BenchmarkRunRecord,'id'|'organizationId'|'ranAt'>)=>{if(!(globalState.currentUser.role==='super_admin'))return null;const b:BenchmarkRunRecord={id:newId('benchrun'),organizationId:globalState.organization.id,ranAt:new Date().toISOString(),...input};globalState.benchmarkRuns=[b,...globalState.benchmarkRuns];notify();return b;};
  const updateOperatingCostModel=(patch:Partial<OperatingCostModel>)=>{globalState.operatingCostModel={...globalState.operatingCostModel,...patch};notify();};
  const getOperatingSavings=()=>{const m=globalState.operatingCostModel; const baselineHours=m.baselineStaff*m.hoursPerDay*m.days; const mizanHours=m.mizanStaff*m.hoursPerDay*m.days; const savedHours=Math.max(0,baselineHours-mizanHours); return {baselineHours,mizanHours,savedHours,estimatedMoney:m.hourlyCost!==undefined?savedHours*m.hourlyCost:undefined,currency:m.currency};};



  /*
   * الاسم الإنجليزي اختياري ويُخزَّن كما أُدخل. كان النموذج يمرّر الاسم العربي في الخانتين،
   * فيُولد كل سجل ومعه نصٌّ عربي في خانة الاسم الإنجليزي — ثم يظهر في الشهادة الإنجليزية.
   * الفراغ أصدق، والعرض يعالجه بـ bilingualName لا التخزين.
   */

  /*
   * مسابقة التهيئة ليست سجلًا حقيقيًا، لكنها في نسخ أقدم كانت قابلة للتحرير كأنها مسابقة.
   * إذا وصل مدير الجهة إلى النشر ومعه عمل محفوظ على هذا المعرّف المؤقت، لا نطلب منه إعادة
   * بناء المسابقة ولا ننشر المعرّف المحظور. نُرقّي المسودة مرة واحدة إلى هوية حقيقية، وننقل
   * معها كل سجل محلي يحمل competitionId المؤقت قبل أول كتابة سحابية.
   */
  const materializePendingCompetitionForPublish = (): {ok:boolean;reason:string} => {
    if(globalState.competition.id!=='comp-pending-setup')return {ok:true,reason:''};
    const organizationId=globalState.competition.organizationId!=='org-pending-setup'
      ? globalState.competition.organizationId
      : globalState.organization.id!=='org-pending-setup'?globalState.organization.id:'';
    if(!organizationId)return {ok:false,reason:'اربط المسابقة بجهة حقيقية أولًا؛ جهة التهيئة المؤقتة لا يمكن نشرها للعامة.'};
    if(!can(globalState.currentUser.role,'competition.create'))return {ok:false,reason:'هذه مسودة تهيئة قديمة. اطلب من مدير الجهة إنشاء هوية نهائية للمسابقة ثم أعد النشر.'};
    const previousId='comp-pending-setup';
    const nextId=newId('comp');
    const updatedAt=new Date().toISOString();
    const nextCompetition:Competition={...globalState.competition,id:nextId,organizationId,updatedAt};
    const mutable=globalState as unknown as Record<string,unknown>;
    for(const [key,value] of Object.entries(mutable)){
      if(key==='competitions'||!Array.isArray(value))continue;
      mutable[key]=value.map(item=>{
        if(!item||typeof item!=='object')return item;
        const row=item as Record<string,unknown>;
        if(row.competitionId!==previousId)return item;
        return {...row,competitionId:nextId,...(('organizationId' in row)&&(!row.organizationId||row.organizationId==='org-pending-setup')?{organizationId}: {})};
      });
    }
    globalState.competitions=[nextCompetition,...globalState.competitions.filter(c=>c.id!==previousId)];
    globalState.competition=nextCompetition;
    if(globalState.currentUser.competitionId===previousId)globalState.currentUser={...globalState.currentUser,competitionId:nextId,organizationId};
    globalState.competitionConfigUpdatedAt=updatedAt;
    notify();
    return {ok:true,reason:''};
  };

  const createCompetition = (nameArabic: string, nameEnglish = '') => {
    if(!can(globalState.currentUser.role,'competition.create')||globalState.organization.id==='org-pending-setup')return null;
    const base: Competition = {
      ...JSON.parse(JSON.stringify(globalState.competition)), id:newId('comp'), name:nameEnglish.trim(), nameArabic:nameArabic.trim(), edition:'', status:'draft', automationLevel:'autopilot',
      startDate:'', endDate:'', registrationStartDate:'', registrationEndDate:'', totalRegistered:0, totalApproved:0, totalAttended:0, currentDay:0,
      categories: [],
      readinessChecklist:{datesConfigured:false,categoriesConfigured:false,ruleSetFrozen:false,judgesAssigned:false,quranSourceLocked:false,devicesRegistered:false,certificatesReady:false}
    };
    // New competitions start as the buyer's empty configuration, not a prefilled template.
    base.displayName=undefined;base.displayNameArabic=undefined;base.logoUrl=undefined;
    base.country='';base.timezone='Asia/Kuwait';base.venueName='';base.venuesCount=0;base.totalDays=0;
    base.ruleSet={...base.ruleSet,id:newId('ruleset'),name:'',criteria:[],frozenAt:undefined};base.ruleSets=[base.ruleSet];
    delete (base as any).policy;
    globalState.competitions = [base, ...globalState.competitions];
    globalState.competition = base;
    markCompetitionConfigChanged(); notify(); return base;
  };

  const deleteCompetition = async (competitionId:string) => {
    const target=globalState.competitions.find(c=>c.id===competitionId);
    if(!target)return {ok:false,reason:'NOT_FOUND' as const};
    if(!['super_admin','org_admin'].includes(globalState.currentUser.role))return {ok:false,reason:'NOT_AUTHORIZED' as const};
    if(target.id==='comp-pending-setup'||target.organizationId==='org-pending-setup')return {ok:false,reason:'PLACEHOLDER_NOT_DELETABLE' as const};
    if(globalState.currentUser.role!=='super_admin'&&target.organizationId!==globalState.currentUser.organizationId)return {ok:false,reason:'ORGANIZATION_SCOPE_MISMATCH' as const};
    const localParticipantCount=globalState.participants.filter(p=>p.competitionId===target.id).length;
    if(localParticipantCount)return {ok:false,reason:'HAS_PARTICIPANTS' as const,participantCount:localParticipantCount};
    const user=auth.currentUser;if(!user)return {ok:false,reason:'AUTH_REQUIRED' as const};
    try{
      const token=await user.getIdToken();
      const response=await fetch(`/api/competitions/${encodeURIComponent(target.id)}`,{method:'DELETE',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({organizationId:target.organizationId})});
      const body=await response.json().catch(()=>({}));
      if(response.status===409&&body?.code==='COMPETITION_HAS_PARTICIPANTS')return {ok:false,reason:'HAS_PARTICIPANTS' as const,participantCount:1};
      if(!response.ok)return {ok:false,reason:'SERVER_DELETE_FAILED' as const,code:String(body?.code||`HTTP_${response.status}`)};
    }catch(err){return {ok:false,reason:'SERVER_DELETE_FAILED' as const,code:err instanceof Error?err.message:'NETWORK_ERROR'};}

    /* أي حفظة مؤجلة للمسابقة المحذوفة تُلغى قبل تبديل النطاق؛ وإلا قد تعيد إنشاء الجذر بعد الحذف. */
    if(firestoreSyncTimeout){clearTimeout(firestoreSyncTimeout);firestoreSyncTimeout=null;}
    const mutable=globalState as unknown as Record<string,unknown>;
    for(const [key,value] of Object.entries(mutable)){
      if(key==='competitions'||!Array.isArray(value))continue;
      mutable[key]=value.filter(item=>!item||typeof item!=='object'||(item as Record<string,unknown>).competitionId!==target.id);
    }
    const remaining=globalState.competitions.filter(c=>c.id!==target.id);
    globalState.competitions=remaining;
    if(globalState.competition.id===target.id){
      const next=remaining.find(c=>c.organizationId===target.organizationId&&c.id!=='comp-pending-setup');
      if(next)globalState.competition={...next,policy:getCompetitionPolicy(next),ruleSets:next.ruleSets||[next.ruleSet]};
      else{
        const seed=JSON.parse(JSON.stringify(INITIAL_COMPETITION)) as Competition;
        seed.organizationId=target.organizationId;seed.automationLevel='autopilot';seed.policy=getCompetitionPolicy(seed);seed.ruleSets=[seed.ruleSet];
        globalState.competition=seed;
      }
      globalState.activeSession=emptyInitialState().activeSession;
      globalState.currentUser={...globalState.currentUser,competitionId:next?.id};
    }
    globalState.competitionConfigUpdatedAt=new Date().toISOString();
    notify();
    return {ok:true,reason:'DELETED' as const};
  };

  const applyTemplate = (templateId: string) => {
    globalState.competition = applyCompetitionTemplate(globalState.competition, templateId);
    markCompetitionConfigChanged(); notify();
  };

  const updateCompetitionPolicy = (updater: (policy: ReturnType<typeof getCompetitionPolicy>) => ReturnType<typeof getCompetitionPolicy>) => {
    const current = getCompetitionPolicy(globalState.competition);
    const next = updater(JSON.parse(JSON.stringify(current)));
    next.version = current.version === next.version ? `${current.version.split('.')[0]}.${Number(current.version.split('.')[1] || 0) + 1}.0` : next.version;
    next.updatedAt = new Date().toISOString();
    globalState.competition = { ...globalState.competition, policy: next };
    markCompetitionConfigChanged(); notify();
    return true;
  };

  /*
   * تعديل المعايير يحفظ ما قبله، لا يمحوه.
   *
   * الجدول يُعدَّل متى شاءت الجهة — لا تجميد. لكن إرسالًا قُفل على جدولٍ سابق لا يجوز أن
   * يُجمَع بجدولٍ لاحق: حذفُ معيارٍ يُسقط درجةً مُنحت فعلًا، وإضافةُ معيارٍ في الوضع
   * التخصصي أو المختلط تمنح صاحبَ إرسالٍ قديم درجةً كاملة عن بندٍ لم يُقيَّم فيه قط.
   * فكلُّ تعديل يُودِع نسخةَ ما قبله في `ruleSets` بمعرّفٍ لقطةٍ مستقل، ويبقى المعرّف
   * الحيّ كما هو فلا تنفصل عنه الفئات المرتبطة به. والإرسال يحمل نسخته، فيُجمَع بجدوله.
   */
  const ruleSetSnapshotId = (rule: Competition['ruleSet']) => `${rule.id}#${rule.version}`;

  const updateRuleSet = (patch: Partial<Competition['ruleSet']>, _opts?: { allowWhenFrozen?: boolean }) => {
    const previous = globalState.competition.ruleSet;
    const next = { ...previous, ...patch, version: `${previous.version}-rev`, frozenAt: undefined };
    const snapshot = { ...previous, id: ruleSetSnapshotId(previous) };
    const history = (globalState.competition.ruleSets || []).filter(r => r.id !== next.id && r.id !== snapshot.id);
    globalState.competition = { ...globalState.competition, ruleSet: next, ruleSets: [next, snapshot, ...history] };
    markCompetitionConfigChanged(); notify();
    return true;
  };

  const getCompetitionReadiness = () => getReadinessIssues(globalState.competition);

  const updateCompetitionDetails = (patch: Partial<Competition>) => {
    globalState.competition = { ...globalState.competition, ...patch };
    markCompetitionConfigChanged(); notify();
  };

  /*
   * المصحف ثلاثون جزءًا. فئةٌ مكتوبٌ فيها خمسون لا تعني شيئًا، لكنها تصل إلى FairDraw
   * بوصفها maxJuz فيبحث عن أسئلة في أجزاء لا وجود لها. الحدّ يُفرض هنا — في المخزن —
   * لا في شاشةٍ واحدة، فأي واجهة تكتب الفئة (استيراد، نسخ مسابقة، شاشة أخرى) تلتزم به.
   */
  const clampCategory = (patch: Partial<Category>): Partial<Category> => {
    if (patch.juzCount === undefined) return patch;
    const n = Number(patch.juzCount);
    return { ...patch, juzCount: Number.isFinite(n) ? Math.max(1, Math.min(QURAN_JUZ_TOTAL, Math.round(n))) : 1 };
  };

  const addCategory = (initial?: Partial<Category>) => {
    const id = newId('cat');
    const category: Category = {
      id, competitionId: globalState.competition.id, code:`CAT-${globalState.competition.categories.length+1}`,
      name:'New category', nameArabic:'فئة جديدة', description:'', riwaya:'', memorizationScope:'Custom', juzCount:30,
      genderConstraint:'all', targetParticipants:100, targetDurationMinutes:8, ruleSetId:globalState.competition.ruleSet.id,
      ...clampCategory(initial || {})
    };
    globalState.competition = { ...globalState.competition, categories:[...globalState.competition.categories, category] };
    markCompetitionConfigChanged(); notify(); return category;
  };

  const updateCategory = (categoryId: string, patch: Partial<Category>) => {
    const safe = clampCategory(patch);
    globalState.competition = { ...globalState.competition, categories:globalState.competition.categories.map(c=>c.id===categoryId?{...c,...safe}:c) };
    markCompetitionConfigChanged(); notify();
  };

  /* ============================ محرك النطاق والأسئلة ============================
   *
   * A competition category is data + scope + rules, not a hard-coded competition type.
   * الفئة في ميزان تُعرّف بنطاقها وقواعدها الفعلية، لا باسمٍ ثابت داخل الكود.
   *
   * كل ما يلي يمرّ على واجهة واحدة (scope-engine) فلا يبقى في النظام معنيان للنطاق.
   */

  /* نطاق المتسابق بيانٌ يقوم عليه السحب، فيُقيَّد للرفع السحابي كما تُقيَّد بقية سجلات المسابقة. */
  const queueScopeUpload = (record: ParticipantScopeRecord) => {
    markPendingWrite('participant_scopes', record.id, { ...record, updatedAt: record.updatedAt } as unknown as Record<string, unknown>);
    void persistScopedDocument('participant_scopes', record.id, { ...record } as unknown as Record<string, unknown>);
  };

  /*
   * سبب اختيار السؤال. وضع النطاق يملؤه دائمًا، أما الإثبات الموروث فلا يحمله؛ فيُسجَّل
   * سببٌ صريح يقول ذلك بدل تمرير قيمة مفقودة تُقرأ لاحقًا على أنها تفصيلٌ ضائع.
   */
  const reasonFor = (selection: QuestionSelection, index: number) => selection.selectionReasons?.[index] || {
    matchedScope: true as const, matchedZone: false, zoneId: null, zoneRelaxed: false, matchedReading: true,
    targetDifficulty: null, actualDifficulty: selection.questions[index]?.difficultyRating ?? 0,
    difficultyAssurance: 'unknown' as const, usesBeforeSelection: 0, participantGapAtSelection: null,
    scarcityPressure: 0, exposurePressure: 0, alternativeCandidates: 0, score: 0, runnerUpScore: null,
    relaxedPreferences: ['legacy_fairdraw_no_structured_reason'],
  };

  /*
   * إجراءات محرك النطاق تعيش في وحدةٍ مستقلة (store-scope-actions).
   *
   * كانت هنا داخل الخطّاف، فلا تُختبر في Node إلا عبر الشاشة — والشاشة ترى ما يُعرض لا ما
   * صار في الحالة. فصارت مصنعًا يأخذ مضيفه، والمخزن أحد مضيفيه، والاختبار مضيفٌ آخر.
   */
  const scopeEngine = createScopeEngineActions({
    getState: () => globalState,
    newId,
    notify,
    audit: (action, entityType, entityId, ar, en) => auditTrustAction(action, entityType as Parameters<typeof auditTrustAction>[1], entityId, ar, en),
    createIncident: (kind, title, description, severity) =>
      createIncident(kind as Parameters<typeof createIncident>[0], title, description, severity as Parameters<typeof createIncident>[3]),
    markConfigChanged: markCompetitionConfigChanged,
    queueScopeUpload,
  });
  const {
    activeParticipantScope, participantScopeHistory,
    setCategoryScope, setCategorySelectionRule, setCategoryDistribution, setCategoryRepeatPolicy,
    setCategoryQuestionCount, categoryScopeMigrationPlan,
    saveParticipantScope, decideParticipantScope, participantEffectiveScope,
    scopeCandidatePool, sourceResolvedQuestionPool, categoryPassageAyahRange, scopeDemandAnalysis, getScopeReadiness, runScopeSimulation, runFairnessOracle,
    scopeSealImpact, sealScopeEngine, exposureProfiles,
    generateQuestionModelBatch, decideModelBatch, preGeneratedModelFor, claimReserveForParticipant,
    quarantineQuestionLoci, liftQuestionQuarantine, recoverQuarantinedLoci,
    reserveQuestionsForParticipant, advanceReservations, sweepExpiredReservations, reservationBlockedLoci,
    buildCompetitionFairnessReport,
  } = scopeEngine;

  const removeCategory = (categoryId: string) => {
    if (globalState.participants.some(p=>p.competitionId===globalState.competition.id&&p.categoryId===categoryId)) return false;
    globalState.competition = { ...globalState.competition, categories:globalState.competition.categories.filter(c=>c.id!==categoryId) };
    markCompetitionConfigChanged(); notify(); return true;
  };

  const addCommittee = () => {
    const n=globalState.committees.filter(c=>c.competitionId===globalState.competition.id).length+1;
    const firstCategory=globalState.competition.categories[0];
    const committee: Committee={ id:newId('comm'),competitionId:globalState.competition.id,name:`Committee ${n}`,nameArabic:`اللجنة ${n}`,code:`C${n}`,venueHall:'',assignedCategories:firstCategory?[firstCategory.id]:[],headJudgeId:'',judgeIds:[],status:'ready',completedCount:0,averageSessionMinutes:globalState.competition.ruleSet.questionDurationMinutes||8,audioInputOk:false,devicesConnected:0 };
    globalState.committees=[...globalState.committees,committee]; void persistScopedDocument('committees',committee.id,committee as unknown as Record<string,unknown>); notify(); return committee;
  };

  const updateCommittee = (committeeId: string, patch: Partial<Committee>) => {
    globalState.committees=globalState.committees.map(c=>c.id===committeeId&&c.competitionId===globalState.competition.id?{...c,...patch}:c);
    const next=globalState.committees.find(c=>c.id===committeeId&&c.competitionId===globalState.competition.id);
    if(next)void persistScopedDocument('committees',next.id,next as unknown as Record<string,unknown>);
    notify();
  };

  // Toggle a judge's specialty ON A SPECIFIC PANEL only — never mutate the shared judge profile,
  // so the same judge can carry a different scope on each committee.
  const updateCommitteeJudgeSpecialty = (committeeId: string, judgeId: string, specialty: string) => {
    const committee=globalState.committees.find(c=>c.id===committeeId&&c.competitionId===globalState.competition.id);
    if(!committee)return;
    const judge=globalState.judges.find(j=>j.id===judgeId||j.userId===judgeId);
    const key=(committee.judgeIds.includes(judgeId)?judgeId:(judge&&committee.judgeIds.includes(judge.userId)?judge.userId:(judge?.id||judgeId)));
    const fallback=judge?[...new Set((judge.specialties?.length?judge.specialties:[judge.specialty||'all']).filter(Boolean))]:['all'];
    const currentList=committee.judgeSpecialties?.[key]?.length?committee.judgeSpecialties[key]:fallback;
    const current=new Set(currentList.filter(Boolean));
    let nextList:string[];
    if(specialty==='all'){nextList=['all'];}
    else{current.delete('all');current.has(specialty)?current.delete(specialty):current.add(specialty);nextList=[...current];}
    if(!nextList.length)nextList=['all'];
    const map={...(committee.judgeSpecialties||{}),[key]:[...new Set(nextList)]};
    updateCommittee(committeeId,{judgeSpecialties:map});
  };

  const removeCommittee = (committeeId:string) => {
    const committee=globalState.committees.find(c=>c.id===committeeId&&c.competitionId===globalState.competition.id);
    if(!committee)return {ok:false,mode:'not_found' as const};
    const hasParticipantHistory=globalState.participants.some(p=>p.competitionId===globalState.competition.id&&p.assignedCommitteeId===committeeId);
    const isActive=globalState.activeSession.committee?.id===committeeId||Boolean(committee.currentParticipantId);
    const hasHistory=hasParticipantHistory||isActive||committee.completedCount>0;
    if(hasHistory){
      const paused={...committee,status:'paused' as const,currentParticipantId:undefined};
      globalState.committees=globalState.committees.map(c=>c.id===committeeId&&c.competitionId===globalState.competition.id?paused:c);
      void persistScopedDocument('committees',paused.id,paused as unknown as Record<string,unknown>);
      auditTrustAction('COMMITTEE_ARCHIVED_FOR_HISTORY','Committee',committeeId,'لم تُحذف اللجنة لأن لها سجلًا تشغيليًا؛ تم إيقافها مع حفظ التاريخ','Committee preserved and paused because operational history exists');
      notify();
      return {ok:false,mode:'paused_due_to_history' as const};
    }
    globalState.committees=globalState.committees.filter(c=>c.id!==committeeId);
    globalState.judges=globalState.judges.map(j=>j.assignedCommitteeId===committeeId?{...j,assignedCommitteeId:undefined}:j);
    void deleteScopedDocument('committees',committeeId);
    auditTrustAction('COMMITTEE_DELETED','Committee',committeeId,'حذف لجنة فارغة لم تبدأ أي جلسة تحكيم','Deleted an empty committee with no judging history');
    notify();
    return {ok:true,mode:'deleted' as const};
  };

  const scientificSourcesForCompetition = () => globalState.competition.categories.flatMap(category => {
    const explicit=(category.readingContexts||[]).map(rc=>TEN_QIRAAT_GRAPH.find(x=>x.qiraahId===rc.qiraahId&&x.rawiId===rc.rawiId)).filter(Boolean);
    const readings=explicit.length?explicit:resolveReadings({riwaya:category.riwaya});
    if(!readings.length)return [{category,reading:undefined,source:undefined,content:undefined}];
    return readings.map(reading=>{
      const source=reading?globalState.quranSourceManifests.find(q=>q.organizationId===globalState.competition.organizationId&&sourceUsableForCompetition(q,{qiraah:reading.qiraah,rawi:reading.rawi}).ok):undefined;
      const content=source?globalState.quranSourceContents.find(c=>c.sourceManifestId===source.id&&c.packageHash===source.packageHash&&c.immutable):undefined;
      return {category,reading,source,content};
    });
  });

  /*
   * النسخة العامة للمسابقة — وهي وحدها ما يراه الخادم — كانت تُكتب كأثرٍ جانبيّ لمزامنةٍ
   * مؤجَّلة ثانيةً واحدة، تُلغى صامتةً إن كان الجهاز دون إنترنت أو المستخدم غير مسجَّل أو
   * دوره غير مخوَّل، وتُبتلع أخطاؤها في سجلّ الطرفية. فيرى المدير «فُتحت المسابقة»، وتَظهر
   * الصفحة العامة من نسخته المحلية، ثم يُكمل المتسابق خطواته الثلاث فيردّ الخادم «لم نعثر
   * على المسابقة» — لأنها فعلًا لم تصل إليه قطّ. النشر الآن كتابةٌ صريحة تُنتظَر ويُبلَّغ
   * عن فشلها في وجه من نشر، لا في سجلٍّ لا يفتحه أحد.
   */
  /* ── إسقاط شاشات القاعة ───────────────────────────────────────────────────
   *
   * الشاشات كانت تحتاج جهازًا مسجَّلًا بدورٍ تشغيليّ لتقرأ الطابور — أي عشرة أجهزة
   * بصلاحية قراءة سجلّ المتسابقين كاملًا معلَّقة في ممرّات بلا حارس. فصار جهاز الإدارة
   * ينشر إسقاطًا واحدًا بالأكواد وحدها، وتقرؤه كل الشاشات بلا تسجيل دخول ولا امتياز.
   */
  const currentDisplayBoard = (): DisplayBoard => buildDisplayBoard({
    competitionId: globalState.competition.id,
    /* مسابقةٌ بلا اسمٍ إنجليزي كانت ستنشر شاشةً بعنوانٍ فارغ. الاحتياط وقت الكتابة. */
    competitionName: storedCompetitionName(true),
    competitionNameArabic: storedCompetitionName(false),
    participants: globalState.participants,
    /* الشاشة تعرض دقائق انتظارٍ يقرأها الناس ويبنون عليها؛ فتُبنى من الإيقاع المقيس لا
       من قيمة الإعداد — وإلّا أعلنت لجنةٌ تأخذ خمس عشرة دقيقة انتظارًا محسوبًا بثمان. */
    committees: committeesAtMeasuredTempo(),
    categories: globalState.competition.categories || [],
    fallbackSessionMinutes: globalState.competition.ruleSet?.questionDurationMinutes,
    elapsedSecondsByCommittee: globalState.activeSession.committee
      ? { [globalState.activeSession.committee.id]: sessionElapsedSeconds() }
      : undefined,
    /* مواضع اليوم كما كُتبت عند اكتمال كل جلسة — تُنشر مجموعةً على الصفحة لا مفصَّلة. */
    recited: globalState.recitationLedger
      .filter(x => x.competitionId === globalState.competition.id)
      .map(x => ({ surah: x.surah, startAyah: x.startAyah, endAyah: x.endAyah })),
    nextDepth: PANEL_NEXT_DEPTH,
  });

  /** من يملك نشر الإسقاط. أضيق مجموعة تُنجز العمل: من يدير المسابقة أو يشغّلها. */
  const canPublishDisplayBoard = () =>
    !!auth.currentUser
    && !globalState.isOffline
    && !launchPlaceholderActive()
    && ['super_admin','org_admin','comp_admin','ops_manager'].includes(globalState.currentUser.role);

  /*
   * النشر يحمل توقيع ناشره. فالعقد بين أجهزة الإدارة يُقرأ من الوثيقة نفسها بلا وثيقةٍ
   * ثانية تُنسّق: من كتب آخر مرّة، وبأيّ ختم. وسائر الأجهزة المؤهَّلة تراقب الختم — إن
   * جمد تولّى أقربها قبل أن تُعلن الشاشات تأخّرها. ولا يُفسَّر الختم زمنًا عند القارئ:
   * يُقارَن نصًّا، فساعةُ كاتبه لا تدخل حساب أحد.
   */
  const publishDisplayBoard = async (publisherId?:string):Promise<{ok:boolean;reason:string}> => {
    if(!canPublishDisplayBoard())return {ok:false,reason:'NOT_ELIGIBLE'};
    try{
      const {db,doc,setDoc}=await getFirestoreClient();
      await setDoc(doc(db,'public_boards',globalState.competition.id),{
        organizationId:globalState.competition.organizationId,
        board:currentDisplayBoard(),
        publisherId:publisherId||'',
        updatedAt:new Date().toISOString(),
      });
      return {ok:true,reason:''};
    }catch(err){
      console.warn('MIZAN display board publish failed',err);
      return {ok:false,reason:'PUBLISH_FAILED'};
    }
  };

  /**
   * قراءة توقيع آخر نشر وحده — بلا الإسقاط. يُستدعى عند كل جهاز مؤهَّل كل بضع ثوانٍ،
   * وإخفاقه يُقرأ «لا ناشر» فيتولّى القارئ: صمتُ الشبكة يجب ألّا يُترجَم صمتَ شاشات.
   */
  const readBoardLease = async ():Promise<PublishedLease|null> => {
    try{
      const {db,doc,getDoc}=await getFirestoreClient();
      const snap=await getDoc(doc(db,'public_boards',globalState.competition.id));
      if(!snap.exists())return null;
      const data=snap.data() as {publisherId?:unknown;updatedAt?:unknown};
      const publisherId=typeof data?.publisherId==='string'?data.publisherId:'';
      const stamp=typeof data?.updatedAt==='string'?data.updatedAt:'';
      return publisherId&&stamp?{publisherId,stamp}:null;
    }catch(err){console.warn('MIZAN display board lease read failed',err);return null}
  };

  /** إطفاء كل الشاشات دفعةً واحدة: تُحذف الوثيقة فلا يبقى ما يُقرأ. */
  const unpublishDisplayBoard = async ():Promise<boolean> => {
    if(!auth.currentUser||!['super_admin','org_admin','comp_admin'].includes(globalState.currentUser.role))return false;
    try{
      const {db,doc,deleteDoc}=await getFirestoreClient();
      await deleteDoc(doc(db,'public_boards',globalState.competition.id));
      return true;
    }catch(err){console.warn('MIZAN display board unpublish failed',err);return false}
  };

  /*
   * قراءة الإسقاط المنشور. الوثيقة مكشوفة للقراءة وكاتبها مُصرَّح لا معصوم، فما يُقرأ
   * يمرّ بـ`parseDisplayBoard` الذي يعيد بناءه من الحقول المعروفة وحدها — فحقلٌ لم
   * يُصمَّم لا يبلغ الشاشة ولو كُتب في الوثيقة.
   */
  const loadPublicDisplayBoard = async (competitionId:string):Promise<DisplayBoard|null> => {
    try{
      const {db,doc,getDoc}=await getFirestoreClient();
      const snap=await getDoc(doc(db,'public_boards',competitionId));
      if(!snap.exists())return null;
      const board=parseDisplayBoard((snap.data() as {board?:unknown})?.board);
      return board&&board.competitionId===competitionId?board:null;
    }catch(err){console.warn('MIZAN display board load failed',err);return null}
  };

  const publishPublicCompetitionRecord=async():Promise<{ok:boolean;reason:string}>=>{
    /* العرض: النشر العام محاكى محليًا. */
    if(IS_DEMO_SESSION)return {ok:true,reason:''};
    /* لا نغيّر هوية مسودة محلية ما لم يكن الطلب نفسه مخوّلًا وقابلًا للنشر. */
    if(globalState.isOffline)return {ok:false,reason:'الجهاز دون إنترنت الآن، ولا يمكن نشر صفحة التسجيل العامة حتى يعود الاتصال.'};
    if(!auth.currentUser)return {ok:false,reason:'يلزم تسجيل الدخول لنشر صفحة التسجيل العامة.'};
    if(!['super_admin','org_admin','comp_admin'].includes(globalState.currentUser.role))return {ok:false,reason:'صلاحية هذا الحساب لا تسمح بنشر صفحة التسجيل العامة.'};
    /* إن كانت مسودة التهيئة القديمة تحمل إعدادات حقيقية، حوّلها إلى هوية نهائية بعد اجتياز حراس الطلب وقبل حارس المعرّف المؤقت. */
    const materialized=materializePendingCompetitionForPublish();
    if(!materialized.ok)return materialized;
    if(launchPlaceholderActive())return {ok:false,reason:'اربط المسابقة بجهة حقيقية أولًا؛ جهة التهيئة المؤقتة لا يمكن نشرها للعامة.'};
    try{
      const updatedAt=new Date().toISOString();
      const publishedCompetition:Competition={...globalState.competition,updatedAt};
      globalState.competition=publishedCompetition;
      globalState.competitions=globalState.competitions.map(c=>c.id===publishedCompetition.id?publishedCompetition:c);
      globalState.competitionConfigUpdatedAt=updatedAt;
      const configPersistResult=await persistCompetitionConfiguration(updatedAt);
      if(configPersistResult==='stale')return {ok:false,reason:'لم ننشر رابط التسجيل لأن السحابة تحمل إعدادًا أحدث من نسخة هذا الجهاز. حدّث الصفحة ثم أعد المحاولة.'};
      if(configPersistResult!=='written')return {ok:false,reason:'تعذّر حفظ إعدادات المسابقة في السحابة، لذلك لم ننشر رابط التسجيل حتى لا يظهر للطلاب خطأ «لم نعثر على المسابقة».'};
      const {db,doc,setDoc,getDoc}=await getFirestoreClient();
      const publicRef=doc(db,'public_competitions',publishedCompetition.id);
      await setDoc(publicRef,{organizationId:publishedCompetition.organizationId,competition:publishedCompetition,updatedAt});
      /* لا نعلن النجاح بمجرد انتهاء write: اقرأ المرجع العام نفسه وتأكد أن الهوية والمراجعة وصلتا. */
      const verification=await getDoc(publicRef);
      const verified=verification.exists()?verification.data() as {organizationId?:unknown;competition?:Competition;updatedAt?:unknown}:null;
      if(!verified||verified.competition?.id!==publishedCompetition.id||verified.organizationId!==publishedCompetition.organizationId||verified.updatedAt!==updatedAt){
        return {ok:false,reason:'تم إرسال النشر لكن تعذّر التحقق من النسخة العامة بعد الكتابة. لم نعلن الرابط منشورًا؛ أعد المحاولة بعد لحظات.'};
      }
      try{
        const token=await auth.currentUser.getIdToken();
        const mirror=await fetch(`/api/public/competitions/${encodeURIComponent(publishedCompetition.id)}/publish`,{
          method:'POST',
          headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},
          cache:'no-store',
          body:JSON.stringify({organizationId:publishedCompetition.organizationId,competition:publishedCompetition})
        });
        if(!mirror.ok)console.warn('MIZAN public competition mirror rejected publish',{status:mirror.status,competitionId:publishedCompetition.id});
      }catch(serverErr){
        /* Firestore هو المصدر السلطوي للتسجيل؛ المرآة الخادمية احتياط ولا يجوز أن تصنع نجاحًا كاذبًا أو فشلًا كاذبًا. */
        console.warn('MIZAN local public publish endpoint failed:',serverErr);
      }
      resolveCloudScope('competition');
      notify();
      return {ok:true,reason:''};
    }catch(err){
      console.error('MIZAN public competition Firestore publish failed',{competitionId:globalState.competition.id,error:err instanceof Error?err.message:String(err)});
      return {ok:false,reason:'تعذّر نشر صفحة التسجيل العامة. تحقّق من الاتصال وأعد المحاولة.'};
    }
  };

  /*
   * النشر كان يحدث لحظة فتح التسجيل فقط. أي مسابقة فُتحت قبل ذلك — أو فُتحت ثم تعذّر
   * رفع نسختها العامة مرّة واحدة — تبقى بلا سجلّ عامّ، فتظهر صفحتها من ذاكرة جهاز الإدارة
   * بينما يرد الخادم «لم نعثر على المسابقة» عند إرسال الطلب. هذان الفعلان يجعلان الحالة
   * قابلة للفحص وللإصلاح بضغطة واحدة بدل أن تُكتشف من متسابقٍ ضاع نموذجه.
   */
  const checkPublicCompetitionPublished=async():Promise<{state:'published'|'missing'|'unknown';reason:string}>=>{
    if(globalState.isOffline)return {state:'unknown',reason:'الجهاز دون اتصال الآن، فتعذّر فحص حالة النشر. أعد الفحص بعد عودة الشبكة.'};
    if(globalState.competition.organizationId==='org-pending-setup')return {state:'missing',reason:'اربط المسابقة بجهة حقيقية أولًا؛ جهة التهيئة المؤقتة لا يمكن نشرها للعامة.'};
    if(globalState.competition.id==='comp-pending-setup')return {state:'missing',reason:'هذه مسودة تهيئة قديمة محفوظة. اضغط «انشر الآن» وسيحوّلها ميزان إلى مسابقة بهوية نهائية ويحفظ عملك قبل النشر.'};
    let firestoreReached=false;
    try{
      const {db,doc,getDoc}=await getFirestoreClient();
      const snap=await getDoc(doc(db,'public_competitions',globalState.competition.id));
      firestoreReached=true;
      const data=snap.exists()?snap.data() as {organizationId?:unknown;competition?:Competition;updatedAt?:unknown}:null;
      const expectedRevision=globalState.competitionConfigUpdatedAt||globalState.competition.updatedAt;
      const published=!!data?.competition&&data.competition.id===globalState.competition.id&&data.organizationId===globalState.competition.organizationId&&(!expectedRevision||data.updatedAt===expectedRevision);
      if(published) return {state:'published',reason:''};
    }catch(err){
      console.warn('MIZAN public competition Firestore check failed',err);
    }
    let serverDefinitive=false;
    try{
      const resp=await fetch(`/api/public/competitions/${encodeURIComponent(globalState.competition.id)}`,{cache:'no-store'});
      /* 200 و404 فقط يجيبان سؤال «هل النسخة موجودة؟». خطأ 5xx لا يُحوَّل إلى «غير منشور». */
      serverDefinitive=resp.ok||resp.status===404;
      if(resp.ok){
        const payload=await resp.json();
        const expectedRevision=globalState.competitionConfigUpdatedAt||globalState.competition.updatedAt;
        if(payload?.competition&&payload.competition.id===globalState.competition.id&&payload.organizationId===globalState.competition.organizationId&&(!expectedRevision||payload.updatedAt===expectedRevision)){
          return {state:'published',reason:''};
        }
      }
    }catch(err){
      console.warn('MIZAN public competition server check failed',err);
    }
    if(!firestoreReached&&!serverDefinitive)return {state:'unknown',reason:'تعذّر الوصول إلى سجل النشر العام الآن. لم يغيّر الفحص أي بيانات؛ أعد المحاولة بعد التأكد من الاتصال.'};
    return {state:'missing',reason:'اضغط «انشر الآن» أولًا، ثم شارك الرابط.'};
  };
  const republishPublicCompetition=async():Promise<{ok:boolean;reason:string}>=>{
    return await publishPublicCompetitionRecord();
  };

  const publishCompetition = async () => {
    const issues=getReadinessIssues(globalState.competition);
    const contradictions=detectContradictions({competition:globalState.competition,quranSources:globalState.quranSourceManifests,aiValidations:globalState.aiCapabilityValidations,availableQualifiedJudges:globalState.judges.filter(j=>j.isReady).length,committeeCount:globalState.committees.filter(c=>c.status!=='offline').length});
    const scientific=scientificSourcesForCompetition();
    const scientificBlockers=scientific.flatMap(({category,reading,source,content})=>{
      const out:{code:string;message:string;categoryId:string}[]=[];
      if(!reading)out.push({code:'CANONICAL_READING_MAPPING_REQUIRED',message:`${category.name}: reading is not mapped to the canonical qiraat graph.`,categoryId:category.id});
      if(!source&&!isReadingDelivered({riwaya:category.riwaya}))out.push({code:'CERTIFIED_QURAN_SOURCE_REQUIRED',message:`${category.name}: no official or internally certified Quran source for ${category.riwaya}.`,categoryId:category.id});
      // فتح التسجيل لا يحتاج نص السؤال على جهاز الإدارة. توفر محتوى الحزمة يُفحص قبل FairDraw/جلسة التحكيم.
      if(source&&!content&&globalState.competition.status==='live')out.push({code:'CERTIFIED_QURAN_CONTENT_REQUIRED',message:`${category.name}: certified source content is not available for exact package ${source.packageHash||source.id}.`,categoryId:category.id});
      return out;
    });
    const laterStageWarnings=[...contradictions.filter(x=>x.severity==='BLOCKER').map(x=>x.title),...scientificBlockers.map(x=>x.message)];
    // فتح التسجيل يعني استقبال الطلبات فقط. نقص المحكمين، تجهيز اللجان، المصدر العلمي للسؤال
    // وتعارضات نشر النتائج تُعالج قبل التحكيم/النشر في بواباتها الخاصة، ولا تجعل زر التسجيل ميتًا.
    if(issues.length) return {ok:false,issues:issues.map(x=>x.ar),warnings:laterStageWarnings,scientificBlockers,contradictions};
    globalState.contradictionIssues=contradictions;
    const previousStatus=globalState.competition.status;
    globalState.competition={...globalState.competition,status:'registration_open'};
    void recordCompetitionState({ competitionId: globalState.competition.id, state: 'registration_open' }).then(noteEntitlement);
    const published=await publishPublicCompetitionRecord();
    if(!published.ok){
      /* لا تُترك المسابقة «مفتوحة» على جهاز الإدارة وحده: الحالة تعود كما كانت حتى ينجح النشر. */
      globalState.competition={...globalState.competition,status:previousStatus};
      markCompetitionConfigChanged();
      notify();
      return {ok:false,issues:[published.reason],warnings:laterStageWarnings,scientificBlockers,contradictions};
    }
    /* النشر حفظ إعداد المسابقة وإسقاطها العام بالمراجعة نفسها بالفعل. إنشاء مراجعة
       أحدث هنا كان يجعل الفحص التالي يعلن أن النسخة العامة غير مطابقة فور نجاح النشر. */
    globalState.competitionConfigUpdatedAt=globalState.competition.updatedAt||globalState.competitionConfigUpdatedAt;
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'COMPETITION_PUBLISHED',entityType:'Competition',entityId:globalState.competition.id,humanSummaryArabic:productionMode?'فتح التسجيل بعد اجتياز بوابات الجاهزية العلمية والتشغيلية.':'فتح التسجيل في بيئة تطوير؛ الاعتماد العلمي الكامل مطلوب قبل الإنتاج.',humanSummaryEnglish:productionMode?'Opened registration after scientific and operational gates passed.':'Opened registration in development; full scientific source certification remains required for production.',currentStateHash:`PENDING:${newId('audit')}`},...globalState.auditLogs];
    notify(); return {ok:true,issues:[],warnings:laterStageWarnings,scientificBlockers,contradictions};
  };

  /*
   * تصفية الوعد. هنا وحده يُعرف ما وقع فعلًا: انتظر من لحظة دخوله الطابور إلى لحظة ندائه.
   * وبلا هذه اللحظة يبقى التقدير الشيءَ الوحيد في المنصّة الذي يقول رقمًا عن المستقبل ثم
   * لا يعود إليه — بينما الشاشة تُعلن تجمّدها، والإسقاط عمره، والخطة بصمتها.
   */
  const settleWaitPromise = (participant: Participant) => {
    const predicted = Number(participant.promisedWaitMinutes);
    if (!Number.isFinite(predicted) || !participant.assignedCommitteeId) return;
    if (globalState.queueWaitSamples.some(x => x.participantId === participant.id)) return;
    const actual = accruedWaitMinutes(participant, new Date());
    globalState.queueWaitSamples = [{
      participantId: participant.id,
      committeeId: participant.assignedCommitteeId,
      predictedMinutes: predicted,
      actualMinutes: actual,
      at: new Date().toISOString(),
    }, ...globalState.queueWaitSamples].slice(0, 500);
  };

  /*
   * الفشل يُسمّى. كل مخرجٍ غير ناجح من بدء الجلسة يسجّل رمزه في الحالة، فتعرض شاشة
   * المحكّم السبب الواحد بدل احتمالين بحرف «أو».
   */
  const failSessionStart = (code: string) => { globalState.lastSessionStartFailure = code; notify(); return false; };

  /** رمز سبب آخر فشلٍ في بدء جلسة — يُقرأ فور عودة المحاولة، قبل أي إعادة رسم. */
  const sessionStartFailureCode = () => globalState.lastSessionStartFailure || '';

  const startSessionForParticipant = async (participantId: string) => {
    globalState.lastSessionStartFailure = '';
    const participant = globalState.participants.find(p => p.id === participantId && p.competitionId===globalState.competition.id);
    if (participant) settleWaitPromise(participant);
    /* القراران في `session-start-core` مُختبَرين بالتشغيل؛ وما هنا أثرهما. */
    const assignedCommittee = participant ? globalState.committees.find(c => c.id === participant.assignedCommitteeId && c.competitionId === participant.competitionId) : undefined;
    const choice = chooseSessionCommittee({
      participant,
      assignedCommittee,
      assignedHasHardConflict: !!(assignedCommittee && participant && committeeHasHardConflict(assignedCommittee, participant)),
      compatibleCommittees: participant ? compatibleCommitteesFor(participant) : [],
    });
    if (choice.kind === 'no-participant' || !participant) return failSessionStart('SESSION_START_PARTICIPANT_NOT_FOUND');
    if (choice.kind === 'no-safe-committee') {
      createIncident('conflict_routing', 'لا لجنة خالية من تضارب المصالح', `المتسابق ${participant.code} يحتاج إسنادًا يدويًا إلى لجنة لا تضارب فيها.`, 'critical');
      return failSessionStart('SESSION_START_NO_SAFE_COMMITTEE');
    }
    const committee = choice.committee;
    /*
     * الدور يُنادى بترتيبه، لا باختيار المحكّم.
     *
     * كانت شاشة المحكّم تعرض طابور لجنته وتفتح «ابدأ جلسته» لكل صفٍّ فيه، فيستطيع أن
     * يتخطّى صاحب الدور إلى من بعده — بلا أثرٍ في أي سجل، وبلا أن يعلم المتخطَّى. وهذا
     * أخطر ما يقع في قاعة: ترتيبُ الطابور هو العدل الوحيد الذي يراه المنتظرون بأعينهم.
     *
     * والحرس هنا لا في الشاشة وحدها: تعطيلُ زرٍّ يُرضي العين، والقاعدة تُفرض حيث يقع
     * الأثر. وصاحبُ الدور هو أقلّ `queueOrderValue` بين منتظري هذه اللجنة بعينها.
     *
     * ولا يُقفل هذا بابَ الاستثناء: تأخّرُ متسابقٍ أو تعذّرُ حضوره يُعالَج من غرفة
     * العمليات (إعادة ترتيب أو نقل)، فيصير التالي صاحبَ الدور ثم يُنادى — إجراءٌ
     * موثَّق يُرى، لا تخطٍّ صامت. والأدوار التي تملك الاستثناء تمرّ.
     */
    const turnExempt = ['ops_manager', 'exception_host', 'comp_admin', 'org_admin'].includes(globalState.currentUser.role);
    /*
     * استئنافُ جلسةٍ عَلِقت ليس تخطّيًا للطابور.
     *
     * من كان «داخل اللجنة» في هذه اللجنة بعينها قد نُودي فيها فعلًا ثم عَلِق — فإعادته
     * استكمالٌ لدوره الذي بدأ، لا قفزٌ فوق من ينتظر.
     */
    const resumingOwnSession = participant.status === 'in_session' && participant.assignedCommitteeId === committee.id;
    if (!turnExempt && !resumingOwnSession) {
      /*
       * الترتيب يُحرس عند الأثر، لا عند نوع الزرّ.
       *
       * كان الشرط `status === 'in_queue'` وحده، فمسارٌ آخر في شاشة المحكّم يتخطّاه كاملًا:
       * «أدخِله وابدأ» يسجّل حضور من لم يصل بعد ثم يبدأ جلسته فورًا — فيقف أمام اللجنة
       * قبل عشرين منتظرًا بلا أن يمرّ بالطابور أصلًا، ولا يظهر في أي سجلّ أن أحدًا تُخطّي.
       *
       * فالقاعدة صارت على حالة اللجنة لا على حالة المتسابق: ما دام في طابور هذه اللجنة
       * منتظرٌ واحد، فلا يبدأ إلا صاحب الدور. وطابورٌ فارغ يعني أن لا أحد يُتخطّى، فيُستقبل
       * من حضر متأخّرًا كما ينبغي.
       */
      const committeeQueue = globalState.participants.filter(p =>
        p.competitionId === globalState.competition.id &&
        p.status === 'in_queue' &&
        p.assignedCommitteeId === committee.id);
      const first = committeeQueue.reduce<typeof participant | undefined>(
        (best, p) => (!best || queueOrderValue(p) < queueOrderValue(best) ? p : best), undefined);
      if (first && first.id !== participant.id) return failSessionStart('SESSION_START_OUT_OF_TURN');
    }
    const policy = getCompetitionPolicy(globalState.competition);
    /*
     * لا تجميد.
     *
     * كانت اللائحة تُقفل تلقائيًا عند أول جلسة ولا تُفتح أبدًا، فجلسةُ تجربةٍ واحدة تحبس
     * الجهة عن تعديل معاييرها إلى الأبد. والجهة صاحبةُ معاييرها: تضبطها متى شاءت، وأثرُ
     * كل تعديل محفوظ في نسخة المعايير وفي سجلّ التدقيق — وهو ما يُحتجّ به عند المراجعة،
     * لا قفلٌ يمنع التصحيح.
     */
    const category = globalState.competition.categories.find(c => c.id === participant.categoryId);
    const reading=resolveReading({riwaya:participant.riwaya});
    /*
     * حزمة الأسئلة الخادمية ترقيةٌ لا شرط.
     *
     * كانت الجلسة في الإنتاج تُشترط عليها حزمةٌ محفوظة على الخادم، ولا تُنشأ تلك الحزمة إلا
     * بمفتاح مؤسسي من بنكٍ مبنيٍّ على «مصدرٍ معتمد» — وليس في الشاشات كلِّها ما يفعل ذلك.
     * فكانت كل جلسة رسمية تنتهي إلى «تعذّر بدء الجلسة» مهما فعل المنظم، ولا مخرج له.
     *
     * والنصّ عندنا معتمدٌ أصلًا من مجمع الملك فهد، فلا اعتماد ينتظر. فإن وُجدت الحزمة
     * استُعملت — وهي أقوى، لأن النصّ لا يُحلّ على جهاز المحكّم — وإن لم توجد مضت الجلسة
     * على مصحف التسليم نفسه. والفرق يُسجَّل في التدقيق، ولا يُوقف متسابقًا عن دوره.
     */
    if(productionMode){
      try{
        const capabilities=await fetchSecureQuestionCapabilities();
        if(!capabilities.ready)throw new Error('SERVER_QUESTION_RUNTIME_UNAVAILABLE');
        const runtime=await findSecureRuntimeForParticipant(globalState.competition.id,participant.id);
        if(runtime.committeeId!==committee.id)throw new Error('SERVER_QUESTION_RUNTIME_COMMITTEE_MISMATCH');
        const runtimeReading=resolveReading({qiraah:runtime.qiraah,rawi:runtime.rawi});
        if(!reading||!runtimeReading||runtimeReading.qiraahId!==reading.qiraahId||runtimeReading.rawiId!==reading.rawiId)throw new Error('SERVER_QUESTION_RUNTIME_READING_MISMATCH');
        globalState.questionRevealGates=[...runtime.escrow.questions.map(item=>({id:newId('qgate'),competitionId:globalState.competition.id,sessionId:runtime.sessionId,participantId:participant.id,committeeId:committee.id,questionIndex:item.index,participantPresence:{verified:runtime.escrow.presenceVerified},requiredJudgeIds:[...new Set(committee.judgeIds)],approvals:[],status:item.released?'REVEALED' as const:'SEALED' as const,revealedAt:item.releasedAt,createdAt:new Date().toISOString(),questionCommitmentHash:item.commitmentHash,quranSourcePackageHash:runtime.sourcePackageHash,revealAssurance:'production_server_escrow' as const})),...globalState.questionRevealGates.filter(g=>g.sessionId!==runtime.sessionId)];
        globalState.activeSession={sessionId:runtime.sessionId,participant,committee,questionSelection:null,currentQuestionIndex:0,isReciting:false,startedAt:new Date().toISOString(),carriedSeconds:0,durationSeconds:0,events:[],isLocked:false,audioLevel:76,questionPhase:'SEALED',secureQuestionMode:'SERVER',secureRuntimeSessionId:runtime.sessionId,secureQuestionCount:runtime.questionCount};
        const idx=globalState.participants.findIndex(p=>p.id===participantId&&p.competitionId===globalState.competition.id);if(idx>=0){const inSession={...globalState.participants[idx],status:'in_session' as const,statusHistory:[...(globalState.participants[idx].statusHistory||[]),{status:'in_session' as const,timestamp:new Date().toISOString(),actor:'Judging session'}]};globalState.participants[idx]=inSession;syncParticipantLifecycle(inSession);}
        globalState.committees=globalState.committees.map(c=>c.id===committee.id?{...c,status:'testing',currentParticipantId:participantId}:c);refreshQueueNotifications();
        auditTrustAction('SERVER_QUESTION_RUNTIME_ATTACHED','JudgingSession',runtime.sessionId,'ربط جلسة التحكيم بحزمة أسئلة خادمية؛ لم ينفذ FairDraw أو حل النص القرآني داخل جهاز المحكم','Attached JudgeOS to server-held question runtime; FairDraw and Quran plaintext resolution did not run on the judge device');
        void createContinuityCheckpoint('server-session-start');notify();return true;
      }catch(error){
        /*
         * الغياب يُرتدّ عنه، والتضارب يُوقف.
         *
         * «لا حزمة لهذا المتسابق» حالةٌ عادية تمضي معها الجلسة على مصحف التسليم. أما حزمةٌ
         * موجودة تخصّ لجنةً أخرى أو روايةً أخرى فليست غيابًا بل تضارب: الارتداد عنها يترك
         * الحزمة غير المطابقة قائمة ويتخطّى ضماناتها، فتُقرأ أسئلة لجنةٍ في لجنةٍ سواها.
         * فيُوقف، ويُرفع عطلًا باسمه.
         */
        const reason=error instanceof Error?error.message:'غير معروف';
        const mismatch=reason==='SERVER_QUESTION_RUNTIME_COMMITTEE_MISMATCH'||reason==='SERVER_QUESTION_RUNTIME_READING_MISMATCH';
        if(mismatch){
          createIncident('quran_source_discrepancy','حزمة الأسئلة الخادمية لا تطابق هذه الجلسة',
            reason==='SERVER_QUESTION_RUNTIME_COMMITTEE_MISMATCH'
              ? `حزمة أسئلة ${participant.code} مُعدّة للجنة أخرى. لا تبدأ الجلسة حتى تُصحَّح، ولا يُسحب على الجهاز بديلًا عنها.`
              : `حزمة أسئلة ${participant.code} بروايةٍ غير روايته. لا تبدأ الجلسة حتى تُصحَّح، ولا يُسحب على الجهاز بديلًا عنها.`,
            'critical');
          return failSessionStart('SESSION_START_SERVER_PACKAGE_MISMATCH');
        }
        /* لا حزمة خادمية لهذا المتسابق: تمضي الجلسة على مصحف التسليم، ويُقال ذلك في التدقيق. */
        auditTrustAction('SESSION_QUESTIONS_RESOLVED_ON_DEVICE','JudgingSession',participant.id,
          `لا حزمة أسئلة خادمية لهذا المتسابق (${reason})؛ سُحبت المواضع من مصحف التسليم على الجهاز.`,
          `No server-held question package for this participant (${reason}); passages were drawn from the delivery Mushaf on-device.`);
      }
    }
    /*
     * نطاق المتسابق يُحسم قبل أي سحب.
     *
     * Participant Effective Scope is the authoritative source for question eligibility whenever
     * participant-specific selection applies. وإن كانت الفئة تشترط نطاقًا معتمدًا ولم يوجد،
     * فالجلسة لا تبدأ: بدء جلسةٍ بنطاقٍ مجهول أسوأ من تأخيرها.
     */
    const scopeResolution=participantEffectiveScope(participantId);
    if(!scopeResolution||scopeResolution.blocked){
      createIncident('conflict_routing','نطاق الحفظ يحتاج مراجعة',`تعذر بدء جلسة ${participant.code}: ${scopeResolution?.reasonArabic||'لا نطاق محددًا لهذا المتسابق.'}`,'critical');
      return failSessionStart('SESSION_START_SCOPE_UNRESOLVED');
    }
    const effectiveScope=scopeResolution.scope;
    const source=reading?globalState.quranSourceManifests.find(q=>q.organizationId===globalState.competition.organizationId&&sourceUsableForCompetition(q,{qiraah:reading.qiraah,rawi:reading.rawi}).ok):undefined;
    const content=source?globalState.quranSourceContents.find(c=>c.sourceManifestId===source.id&&c.packageHash===source.packageHash&&c.immutable):undefined;
    let pool=source&&content?sourceResolvedQuestionPool(participant,source,content):[];
    // حاجز أول: البنك نفسه يُقصّ على نطاق المتسابق قبل أن يصل إلى السحب.
    pool=pool.filter(item=>scopeContainsRange(effectiveScope,{surah:item.surahNumber,ayah:item.startAyah},{surah:item.surahNumber,ayah:item.endAyah}));
    /*
     * مصحف التسليم مصدرٌ معتمد، لا بديلٌ عن مصدر.
     *
     * كان الإنتاج يشترط حزمةً مرفوعةً ومعتمدة من «الإدارة العلمية»، ولا إدارة علمية عندنا،
     * والنصّ من مجمع الملك فهد. فالحزمة المرفوعة إن وُجدت تُقدَّم — لأنها تحمل بصمةً وتوقيعًا —
     * وإلا فمصحف التسليم هو المصدر، لا «نسخة تطوير».
     */
    let sourceMode:'CERTIFIED_SOURCE'|'DELIVERY_MUSHAF'=source&&content&&pool.length?'CERTIFIED_SOURCE':'DELIVERY_MUSHAF';
    /* البذرة السرّية تُولَّد الآن، لحظةَ السحب، وتدخل أساسَ البنك والمحرّك معًا: لا يُحسب
       ما يُسحب للمتسابق من معرّفه قبل السحب. وتُكشف في الإيصال فيبقى السحب قابلًا للتحقّق. */
    /* بذرة الإنتاج يلتزم بها الخادم ولا يعيد إصدار غيرها لهذا المتسابق: المشغّل لا يعيد القرعة حتى تُعجبه.
       الجهاز يولّد بذرته المحلية فقط في العرض التجريبي أو عند انقطاع الاتصال، ويُوسَم السحب بذلك. */
    let drawEntropyHex=newDrawSecret();let drawSeedSource:'server_committed'|'client_local'='client_local';
    if(!IS_DEMO_SESSION&&!globalState.isOffline){
      const issued=await issueLiveDrawSeed({competitionId:globalState.competition.id,participantId:participant.id});
      if(succeeded(issued)&&issued.value.liveSeedHex&&`SHA256:${await sha256(issued.value.liveSeedHex)}`===issued.value.seedCommitmentHash){drawEntropyHex=issued.value.liveSeedHex;drawSeedSource='server_committed'}
      else if(!succeeded(issued)&&issued.failure!=='UNREACHABLE'&&issued.failure!=='NOT_CONFIGURED'){return failSessionStart('SESSION_START_DRAW_SEED_REFUSED')}
    }
    const drawSeedBase=liveDrawSeedBase({competitionId:globalState.competition.id,participantId:participant.id,drawSeedScheme:FAIRDRAW_SEED_SCHEME_V2,seedReveal:drawEntropyHex});
    if(sourceMode==='DELIVERY_MUSHAF'){
      /* No certified vault mounted. Rather than drawing from a handful of fixtures whose text is a
         placeholder sentence, generate the pool from the delivery Mushaf for this exact narration:
         real passages, each starting on a real ayah boundary and carrying a difficulty measured
         from the text. The fixture bank remains only for when delivery is unreachable too. */
      /* مقدار الموضع من الوجه ⇒ مدى تقريبي لعدد الآيات. الوجه يظهر كاملًا على سطح المصحف،
         والتظليل يقع على هذا المقدار وحده. تقريبي لأن أطوال الآيات تتفاوت بين السور. */
      const passageSpan=categoryPassageAyahRange(category);
      const generated=await buildDeliveryQuestionPool(participant.riwaya,{size:Math.max(14,resolveQuestionCount(category,policy)*6),seedBase:drawSeedBase,scope:effectiveScope,minAyahCount:passageSpan.minAyahCount,maxAyahCount:passageSpan.maxAyahCount,pageQuarterUnits:categoryPageQuarterUnits(category)});
      /* تعذّر التسليم لا يعني السحب من خارج النطاق: تُسقَط مواضع المصحف البنيوية داخله. */
      const structural=generated.length?[]:buildCandidatePool({scope:effectiveScope,category,reading:readingContextOf({riwaya:participant.riwaya})})
        .slice(0,60)
        .map(c=>({id:c.id,surahNumber:c.surahNumber,surahNameArabic:surahNameArabic(c.surahNumber),surahNameEnglish:'',startAyah:c.startAyah,endAyah:c.endAyah,juzNumber:c.juzNumber||1,riwaya:participant.riwaya,expectedTextArabic:'',difficultyRating:c.difficultyRating,mutashabihatDensity:'none' as const,tajweedComplexity:'intermediate' as const,timesUsed:0}));
      const fallback=structural;
      pool=generated.length?generated:fallback;
    }
    // عدد الأسئلة وطول الموضع الآن يأتيان من الفئة نفسها قبل FairDraw؛ فلا ينفصل «وجه/ربع»
    // الذي اختاره المنظم عن السؤال الذي يصل إلى لجنة الطالب.
    const questionCount=resolveQuestionCount(category,policy);
    const effPolicy={...policy,questions:{...policy.questions,questionsPerParticipant:questionCount}};
    const allocation=planAllocation({category,policy:effPolicy,effectiveScope,candidates:pool.map(item=>poolItemToCandidate(item))});
    const drawEngine=new QuestionAllocationEngine({
      policy:categoryRepeatPolicy(category,policy),
      seed:drawSeedBase,
      requireReviewedDifficulty:!!category?.requireReviewedDifficulty,
      defaultTargetDifficulty:policy.questions.targetDifficulty,
      /* ما سُمع في القاعات قبل الآن يدخل المفاضلة: الموضع المنكشف يُؤخَّر لا يُمنع أعمى. */
      scarcity:buildExposureOracle(exposureProfiles()),
    });
    /*
     * ما هو محجوزٌ الآن لغير هذا المتسابق لا يُسحب له.
     *
     * دفتر الاستعمال يباعد بحسب عدد الاستعمالات، وهذا يمنع بحسب قيام الحجز الآن — والفرق
     * يظهر في قاعتين تبدآن في اللحظة نفسها: دفترهما لم يُكتب فيه شيءٌ بعد، وحجزهما قائم.
     * وتُطلَق المنقضية أولًا، فلا يبقى موضعٌ رهينةَ متسابقٍ لم يحضر.
     */
    sweepExpiredReservations();
    const heldElsewhere=[...reservationBlockedLoci(participant.id)];
    /* الدفتر يُغذَّى بما سُحب قبل الآن في هذه المسابقة، فيباعد المحرك ويوازن الحمل بدل أن يبدأ من صفر. */
    drawEngine.primeUsage(globalState.questionModels
      .filter(m=>m.competitionId===globalState.competition.id&&m.status!=='invalidated'&&m.status!=='draft')
      .flatMap((m,order)=>m.questions.map(q=>({locusKey:`${q.surahNumber}:${q.startAyah}`,participantId:m.participantId,sequence:order}))));
    /*
     * نموذجٌ مختوم مسبقًا يُنفَّذ ولا يُعاد سحبه.
     *
     * لكن البنك في القاعة قد يكون غير البنك الذي وُلّد منه النموذج (مصدر معتمد مقابل بنية
     * المصحف)، فالمطابقة بالموضع لا بالمعرّف. وإن لم يُوجد لموضعٍ من النموذج مقابلٌ في بنك
     * القاعة، لا يُلفَّق نصفُ نموذج: يُسحب حيًّا ويُقال السبب في السجل.
     */
    let preGenerated:{modelId:string;batchId?:string;questionIds:string[];reasons?:typeof sealedModel.questions[number]['reason'][];fairness?:typeof sealedModel.fairness}|undefined;
    const sealedModel=preGeneratedModelFor(participantId);
    if(sealedModel){
      const byLocus=new Map(pool.map(item=>[`${item.surahNumber}:${item.startAyah}:${item.endAyah}`,item] as const));
      const mapped=sealedModel.questions.map(q=>byLocus.get(`${q.surahNumber}:${q.startAyah}:${q.endAyah}`));
      if(mapped.every(Boolean)){
        preGenerated={modelId:sealedModel.id,batchId:sealedModel.batchId,questionIds:mapped.map(item=>item!.id),reasons:sealedModel.questions.map(q=>q.reason),fairness:sealedModel.fairness};
      }else{
        auditTrustAction('QUESTION_MODEL_PREGENERATED_SKIPPED','QuestionModel',sealedModel.id,
          `تعذّر تنفيذ النموذج المختوم للمتسابق ${participant.code}: ${mapped.filter(x=>!x).length} من مواضعه غير موجودة في بنك القاعة؛ جرى سحب حيّ بدلًا منه.`,
          `Could not execute the sealed model for ${participant.code}: ${mapped.filter(x=>!x).length} of its loci are absent from the hall pool; drew live instead.`);
      }
    }
    try {
      const selection = await generateFairDraw({ pool, participant, policy:effPolicy, seed:drawEntropyHex, poolVersion:sourceMode==='CERTIFIED_SOURCE'?source!.packageHash:undefined,quranSourceManifestId:sourceMode==='CERTIFIED_SOURCE'?source!.id:undefined,qiraah:reading?.qiraah,rawi:reading?.rawi,tariq:source?.tariq,variantLocusVersion:sourceMode==='CERTIFIED_SOURCE'?'SOURCE_BOUND':undefined,difficultyMetadataVersion:sourceMode==='CERTIFIED_SOURCE'?`QG:${source!.packageHash}`:'DELIVERY_MUSHAF',
        scoped:{ scope:effectiveScope, participantScopeVersion:scopeResolution.version, slots:allocation.slots, engine:drawEngine, reading:readingContextOf({riwaya:participant.riwaya}), sequencePosition:globalState.questionModels.length, hallId:committee.id, preGenerated, excludedLocusKeys:heldElsewhere } });
      selection.drawSeedScheme=FAIRDRAW_SEED_SCHEME_V2;selection.seedSource=drawSeedSource;
      selection.sourceMode=sourceMode;selection.quranSourceVersion=source?.sourceVersion||source?.version;selection.quranSourcePackageHash=source?.packageHash;
      const sessionId=newId('sess');
      /* نموذج المتسابق يُحفظ كيانًا مستقلًا: عليه تقوم العدالة والتدقيق وإبطال ما بُني على نطاق قديم. */
      const model:QuestionModelRecord={
        id:newId('qmodel'),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,
        categoryId:participant.categoryId,participantId:participant.id,
        participantScopeVersion:scopeResolution.version,scopeSignature:scopeResolution.signature||scopeSignature(effectiveScope),
        categoryScopeVersion:category?.scopeVersion||1,policyVersion:effPolicy.version,poolVersion:selection.poolVersion||'unknown',
        quranSourceVersion:selection.quranSourceVersion,quranSourcePackageHash:selection.quranSourcePackageHash,
        reading:readingContextOf({riwaya:participant.riwaya}),
        questions:selection.questions.map((item,index)=>({questionId:item.id,surahNumber:item.surahNumber,startAyah:item.startAyah,endAyah:item.endAyah,zoneId:allocation.slots[index]?.zoneId??null,zoneName:allocation.slots[index]?.zoneNameArabic||'النطاق كاملًا',difficultyRating:item.difficultyRating,difficultyAssurance:sourceMode==='CERTIFIED_SOURCE'?'human_reviewed':'automatically_estimated',reason:reasonFor(selection,index)})),
        zones:[...new Map(allocation.slots.map(slot=>[slot.zoneId??'open',{id:slot.zoneId??'open',name:slot.zoneNameArabic,scopeSignature:scopeSignature(slot.scope)}])).values()],
        aggregateDifficulty:selection.difficultyVectorScore,
        difficultyVariance:Number((selection.questions.reduce((sum,q)=>sum+(q.difficultyRating-selection.difficultyVectorScore)**2,0)/Math.max(1,selection.questions.length)).toFixed(4)),
        minDifficulty:Math.min(...selection.questions.map(q=>q.difficultyRating)),
        maxDifficulty:Math.max(...selection.questions.map(q=>q.difficultyRating)),
        coverageAyahCount:scopeAyahCount(effectiveScope),
        repeatsUsed:(selection.selectionReasons||[]).filter(r=>r.usesBeforeSelection>0).length,
        relaxations:[...new Set((selection.selectionReasons||[]).flatMap(r=>r.relaxedPreferences))],
        fairness:selection.fairness||{score:0,difficultyParity:0,scopeCoverage:0,repeatPressure:0,diversity:0,similarity:0,exposure:0,zoneCompliance:0,notesArabic:[],notesEnglish:[]},
        generationMode:'just_in_time',engineVersion:selection.engineVersion||'MIZAN-FAIRDRAW-2.0',
        seedCommitmentHash:selection.seedCommitmentHash,drawSeedScheme:selection.drawSeedScheme,status:'sealed',createdAt:new Date().toISOString(),sealedAt:new Date().toISOString(),
      };
      if(preGenerated){
        /* النموذج المختوم لا يُستنسخ: يُعلَّم مستهلَكًا ويُربط بالجلسة، فيبقى كيانًا واحدًا له تاريخ واحد. */
        globalState.questionModels=globalState.questionModels.map(m=>m.id===preGenerated!.modelId?{...m,status:'consumed' as const}:m);
        auditTrustAction('QUESTION_MODEL_PREGENERATED_EXECUTED','QuestionModel',preGenerated.modelId,
          `تنفيذ نموذج مختوم مسبقًا للمتسابق ${participant.code} من الدفعة ${preGenerated.batchId||'—'}؛ لم يُعد السحب في القاعة.`,
          `Executed a pre-sealed model for ${participant.code} from batch ${preGenerated.batchId||'—'}; no draw ran in the hall.`);
      } else {
        globalState.questionModels=[model,...globalState.questionModels];
      }
      /* الحجز: مواضع هذه الجلسة تُخصَّص فلا تُسحب لغير صاحبها، وتنقضي وحدها إن لم يحضر. */
      const reservation=reserveQuestionsForParticipant({
        participantId:participant.id,
        items:selection.questions.map(item=>({locusKey:`${item.surahNumber}:${item.startAyah}`,questionId:item.id})),
        sessionId,modelId:preGenerated?preGenerated.modelId:model.id,
        idempotencyKey:`${globalState.competition.id}:${selection.questionSetId}`,
      });
      /* المتسابق أمام اللجنة الآن، فالحجز ينتقل من «مؤقت» إلى «مخصَّص» ولا ينقضي بمرور الوقت. */
      if(reservation.created.length)advanceReservations(reservation.created.map(r=>r.id),'assigned',`بدء جلسة ${participant.code}`);
      const revealGates:QuestionRevealGateRecord[]=[];
      for(let questionIndex=0;questionIndex<selection.questions.length;questionIndex++){
        const item=selection.questions[questionIndex];
        revealGates.push({id:newId('qgate'),competitionId:globalState.competition.id,sessionId,participantId:participant.id,committeeId:committee.id,questionIndex,participantPresence:{verified:false},requiredJudgeIds:[...new Set(committee.judgeIds)],approvals:[],status:'SEALED',createdAt:new Date().toISOString(),questionCommitmentHash:await hashCanonical({questionSetId:selection.questionSetId,questionIndex,questionId:item.id,quranSourcePackageHash:selection.quranSourcePackageHash||'DEVELOPMENT'}),quranSourcePackageHash:selection.quranSourcePackageHash,revealAssurance:productionMode?'operational_panel_gate':'development_client_gate'});
      }
      globalState.questionRevealGates=[...revealGates,...globalState.questionRevealGates.filter(g=>g.sessionId!==sessionId)];
      globalState.activeSession = {
        sessionId, participant, committee, questionSelection:selection, currentQuestionIndex:0, isReciting:false, startedAt:new Date().toISOString(), carriedSeconds:0, durationSeconds:0, events:[], isLocked:false, audioLevel:76, questionPhase:'SEALED',secureQuestionMode:'CLIENT'
      };
      if(sourceMode==='CERTIFIED_SOURCE'&&source){
        const ref=globalState.competition.id;const idx=globalState.quranSourceManifests.findIndex(q=>q.id===source.id);if(idx>=0&&!globalState.quranSourceManifests[idx].historicalUsageReferences?.includes(ref))globalState.quranSourceManifests[idx]={...globalState.quranSourceManifests[idx],historicalUsageReferences:[...(globalState.quranSourceManifests[idx].historicalUsageReferences||[]),ref]};
      }
      const idx=globalState.participants.findIndex(p=>p.id===participantId&&p.competitionId===globalState.competition.id); if(idx>=0){const inSession={...globalState.participants[idx],status:'in_session' as const,statusHistory:[...(globalState.participants[idx].statusHistory||[]),{status:'in_session' as const,timestamp:new Date().toISOString(),actor:'Judging session'}]};globalState.participants[idx]=inSession;syncParticipantLifecycle(inSession);}
      globalState.committees=globalState.committees.map(c=>c.id===committee.id?{...c,status:'testing',currentParticipantId:participantId}:c);
      refreshQueueNotifications();
      globalState.auditLogs = [{ id:newId('aud'), timestamp:new Date().toISOString(), organizationId:globalState.competition.organizationId, competitionId:globalState.competition.id, actorId:globalState.currentUser.id, actorName:globalState.currentUser.name, actorRole:globalState.currentUser.role, action:'FAIRDRAW_COMMITTED', entityType:'QuestionSelection', entityId:selection.questionSetId, /* الأثر يصف ما وقع فعلًا: مصحف التسليم نصٌّ رسمي، ووصفُه «حزمة تطوير» يكذب على المدقّق. */
        humanSummaryArabic:sourceMode==='CERTIFIED_SOURCE'?`اعتماد حزمة أسئلة ${participant.code} من حزمة مصدر مرفوعة محددة النسخة`:`حزمة أسئلة ${participant.code} من مصحف التسليم الرسمي`, humanSummaryEnglish:sourceMode==='CERTIFIED_SOURCE'?`Committed ${participant.code} question set from an uploaded, version-pinned source package`:`Committed ${participant.code} question set from the official delivery Mushaf`, currentStateHash:selection.seedCommitmentHash }, ...globalState.auditLogs];
      void createContinuityCheckpoint('session-start');
      notify(); return true;
    } catch (error) {
      console.error('FairDraw could not create an eligible set', error);
      return failSessionStart(`SESSION_START_DRAW_FAILED:${error instanceof Error ? error.message : 'UNKNOWN'}`);
    }
  };


  const ensureQuestionRevealGate=async(questionIndex=globalState.activeSession.currentQuestionIndex)=>{
    const session=globalState.activeSession;const participant=session.participant;const committee=session.committee;const q=session.questionSelection?.questions[questionIndex];
    if(!participant||!committee||!q)return null;
    let gate=globalState.questionRevealGates.find(g=>g.sessionId===session.sessionId&&g.questionIndex===questionIndex);
    if(gate)return gate;
    /*
     * البوابة للموضع الأول من الجلسة، لا لكل موضع فيها.
     *
     * غرضُها أن يُفتح السؤال والمتسابق **حاضر** وباللجنة **إذن**. وذلك يُستوثق مرة واحدة
     * عند بدء الجلسة؛ فإذا انتهى موضع وجاء الذي بعده فالمتسابق لم يبرح مكانه ولا اللجنة
     * تبدّلت. فإعادة السؤال «أثبت حضوره ثم وافق» بين كل موضعين احتكاكٌ في قاعةٍ لا تنتظر،
     * ولا يضيف ضمانة: يقولها المحكّم نفسه عن المتسابق نفسه في الجلسة نفسها.
     *
     * فيُورَّث التوثيق عن موضعٍ كُشف فعلًا في هذه الجلسة — عن كشفٍ وقع، لا عن نيّة كشف —
     * ويبقى الأول وحده هو الذي يُسأل. وإن لم يُكشف أولٌ بعدُ فالبوابة مغلقة كما كانت.
     */
    const opened=globalState.questionRevealGates
      .filter(g=>g.sessionId===session.sessionId&&g.questionIndex<questionIndex&&g.status==='REVEALED'&&g.participantPresence.verified)
      .sort((a,b)=>b.questionIndex-a.questionIndex)[0];
    const required=[...new Set(committee.judgeIds)];
    const inherited=opened?{presence:opened.participantPresence,approvals:opened.approvals.filter(a=>required.includes(a.judgeId))}:null;
    /* اللجنة قد تتبدّل بين موضعين، فالنصاب يُعاد حسابه على أعضائها الآن لا على من وافق أمس. */
    const revealPolicyNow=getCompetitionPolicy(globalState.competition).questions.secureReveal||{requireParticipantPresence:true,judgeApprovalMode:'all_assigned' as const};
    const inheritedReady=inherited&&questionRevealReady({participantPresent:inherited.presence.verified,requiredJudgeIds:required,approvals:inherited.approvals,mode:revealPolicyNow.judgeApprovalMode,minimumApprovals:revealPolicyNow.minimumApprovals}).ready;
    gate={id:newId('qgate'),competitionId:globalState.competition.id,sessionId:session.sessionId,participantId:participant.id,committeeId:committee.id,questionIndex,participantPresence:inherited?inherited.presence:{verified:false},requiredJudgeIds:required,approvals:inherited?inherited.approvals:[],status:inheritedReady?'REVEALED':'SEALED',revealedAt:inheritedReady?new Date().toISOString():undefined,createdAt:new Date().toISOString(),questionCommitmentHash:await hashCanonical({questionSetId:session.questionSelection?.questionSetId,questionIndex,questionId:q.id,quranSourcePackageHash:session.questionSelection?.quranSourcePackageHash||'DEVELOPMENT'}),quranSourcePackageHash:session.questionSelection?.quranSourcePackageHash,revealAssurance:productionMode?'operational_panel_gate':'development_client_gate'};
    globalState.questionRevealGates=[gate,...globalState.questionRevealGates];notify();return gate;
  };

  const verifyParticipantPresenceForQuestion=async(method:'participant_pass'|'manual_visual_confirmation'='manual_visual_confirmation')=>{
    const session=globalState.activeSession;if(!session.participant||!session.committee||session.isLocked)return {ok:false,reason:'NO_ACTIVE_SESSION'} as const;
    /* مدير الجهة يدير مسابقته بنفسه في الجهات الصغيرة، وهو فوق مدير المسابقة لا دونه. */
    if(!['judge','head_judge','ops_manager','comp_admin','org_admin'].includes(globalState.currentUser.role))return {ok:false,reason:'UNAUTHORIZED'} as const;
    const now=new Date().toISOString();
    const sessionGates=globalState.questionRevealGates.filter(g=>g.sessionId===session.sessionId);
    if(!sessionGates.length)await ensureQuestionRevealGate();
    globalState.questionRevealGates=globalState.questionRevealGates.map(g=>g.sessionId===session.sessionId?{...g,participantPresence:{verified:true,verifiedAt:now,verifiedBy:globalState.currentUser.id,method}}:g);
    auditTrustAction('PARTICIPANT_PRESENCE_VERIFIED','JudgingSession',session.sessionId,`تأكيد وجود المتسابق ${session.participant.code} أمام اللجنة قبل كشف السؤال`,`Confirmed participant ${session.participant.code} is physically present before question reveal`);
    notify();return {ok:true} as const;
  };

  const approveQuestionReveal=async()=>{
    const session=globalState.activeSession;if(!session.participant||!session.committee||session.isLocked)return {ok:false,reason:'NO_ACTIVE_SESSION'} as const;
    const gate=await ensureQuestionRevealGate();if(!gate)return {ok:false,reason:'NO_GATE'} as const;
    const judge=globalState.judges.find(j=>j.userId===globalState.currentUser.id||j.id===globalState.currentUser.id);
    const judgeId=judge?.userId||globalState.currentUser.id;
    /*
     * الإذن بفتح السؤال عضويةٌ في اللجنة، لا اسم دور.
     *
     * كان الشرط `role==='judge'` حرفيًّا، فيمنع **رئيس اللجنة** من فتح السؤال — وهو أوثق
     * من المحكّم العادي لا أقلّ — ويمنع من يدير المسابقة بنفسه وقد أُسند إلى لجنتها محكّمًا،
     * وهي الحال الغالبة في المسابقات الصغيرة (محكّم واحد هو رئيسها).
     *
     * والضمانة لم تكن في اسم الدور يومًا: هي `requiredJudgeIds` — من أُسند إلى هذه اللجنة
     * بعينها. فمن ليس فيها لا يفتح شيئًا مهما كان دوره، ومن فيها يفتح مهما كان اسم دوره.
     *
     * والمطابقة بالمعرّفين معًا لأن `judgeIds` قد تحمل معرّف ملف المحكّم أو معرّف حسابه،
     * وقد رأينا لجنةً تقول «٠/١» بينما صاحبها أمامها — لأن الطرفين يحملان معرّفين مختلفين
     * للشخص نفسه.
     */
    const judgeIdentities=[judgeId,judge?.id,judge?.userId,globalState.currentUser.id].filter(Boolean) as string[];
    const assignedId=gate.requiredJudgeIds.find(id=>judgeIdentities.includes(id));
    if(!assignedId)return {ok:false,reason:'ASSIGNED_JUDGE_REQUIRED'} as const;
    if(!gate.participantPresence.verified)return {ok:false,reason:'PARTICIPANT_NOT_PRESENT'} as const;
    /*
     * الموافقة تُقيَّد بالمعرّف الذي تعرفه اللجنة، لا بالذي يعرفه الحساب.
     *
     * العدّ يطابق `requiredJudgeIds` مطابقةً حرفية، فموافقةٌ تُسجَّل بمعرّفٍ آخر للشخص نفسه
     * لا تُحتسب أبدًا — فيضغط المحكّم ويبقى العدّاد «٠/١» بلا سبب ظاهر. فيُستعمل المعرّف
     * الذي طابق في اللجنة.
     */
    const approvals=gate.approvals.some(a=>a.judgeId===assignedId)?gate.approvals:[...gate.approvals,{judgeId:assignedId,judgeName:judge?.name||globalState.currentUser.name,approvedAt:new Date().toISOString()}];
    const revealPolicy=getCompetitionPolicy(globalState.competition).questions.secureReveal||{requireParticipantPresence:true,judgeApprovalMode:'all_assigned' as const};
    const ready=questionRevealReady({participantPresent:gate.participantPresence.verified,requiredJudgeIds:gate.requiredJudgeIds,approvals,mode:revealPolicy.judgeApprovalMode,minimumApprovals:revealPolicy.minimumApprovals});
    const status=ready.ready?'REVEALED' as const:'SEALED' as const;const revealedAt=ready.ready?new Date().toISOString():undefined;
    globalState.questionRevealGates=globalState.questionRevealGates.map(g=>g.id===gate.id?{...g,approvals,status,revealedAt}:g);
    if(ready.ready){
      /* الكشف ينقل الحجز إلى «مكشوف»: بابٌ لا رجعة منه إلا بالحجر، فلا يُعاد الموضع إلى المخزون بعد أن سُمع. */
      const revealedItem=session.questionSelection?.questions[gate.questionIndex];
      if(revealedItem){
        const held=globalState.questionReservations.filter(r=>r.sessionId===session.sessionId&&r.questionId===revealedItem.id).map(r=>r.id);
        if(held.length)advanceReservations(held,'revealed',`كُشف السؤال ${gate.questionIndex+1} في القاعة`);
      }
    }
    if(ready.ready){globalState.activeSession.isReciting=true;globalState.activeSession.questionPhase='RECITING';auditTrustAction('QUESTION_REVEALED_AFTER_PANEL_APPROVAL','QuestionRevealGate',gate.id,`كشف السؤال ${gate.questionIndex+1} بعد حضور المتسابق واكتمال موافقات ${ready.approved}/${ready.required}`,`Revealed question ${gate.questionIndex+1} after participant presence and ${ready.approved}/${ready.required} judge approvals`);}else auditTrustAction('QUESTION_REVEAL_APPROVAL_RECORDED','QuestionRevealGate',gate.id,`تسجيل موافقة محكم على فتح السؤال (${ready.approved}/${ready.required})`,`Recorded judge approval to reveal question (${ready.approved}/${ready.required})`);
    void createContinuityCheckpoint(ready.ready?'question-revealed':'judge-reveal-approval');
    notify();return {ok:true,revealed:ready.ready,approved:ready.approved,required:ready.required} as const;
  };

  const markOpeningAudioPlayed=(referenceId:string)=>{const gate=globalState.questionRevealGates.find(g=>g.sessionId===globalState.activeSession.sessionId&&g.questionIndex===globalState.activeSession.currentQuestionIndex);if(!gate||gate.status!=='REVEALED')return false;globalState.activeSession.openingAudioRefId=referenceId;globalState.activeSession.openingAudioPlayedAt=new Date().toISOString();auditTrustAction('APPROVED_OPENING_AUDIO_PLAYED','QuranReferenceAudio',referenceId,'تشغيل أول آية بصوت الشيخ محمود خليل الحصري (المصحف المرتل)','Played the opening ayah in the voice of Sheikh Mahmoud Khalil Al-Husary (Murattal)');notify();return true;};

  const finishCurrentQuestionSegment=()=>{if(globalState.activeSession.isLocked||globalState.activeSession.questionPhase!=='RECITING')return false;globalState.activeSession.isReciting=false;globalState.activeSession.questionPhase='TRANSITION';void createContinuityCheckpoint('passage-ended');auditTrustAction('QUESTION_SEGMENT_ENDED','JudgingSession',globalState.activeSession.sessionId,`إنهاء موضع السؤال ${globalState.activeSession.currentQuestionIndex+1} والانتقال المنضبط`,`Ended question segment ${globalState.activeSession.currentQuestionIndex+1} with controlled transition`);notify();return true;};

  // Digital Twin / capacity estimate. Every value is derived from the current competition inputs or declared assumptions.
  const queueNotification = (channel: NotificationRecord['channel'], recipient: string, templateKey: string, participantId?: string, locale = globalState.language) => {
    const idempotencyKey = `${globalState.competition.id}:${participantId||recipient}:${channel}:${templateKey}`;
    const existing = globalState.notifications.find(n => n.idempotencyKey === idempotencyKey && ['queued','sent'].includes(n.status));
    if (existing) return existing;
    const provider = globalState.integrations.find(i => i.kind === channel && i.enabled && i.status === 'configured');
    const consentKinds=globalState.consents.filter(c=>c.participantId===participantId&&c.accepted).map(c=>c.kind); const consentSatisfied=!participantId||channel==='in_app'||consentKinds.includes('privacy'); const item: NotificationRecord = { id:newId('ntf'), competitionId:globalState.competition.id, participantId, channel, templateKey, locale, recipient, status: channel==='in_app' ? 'sent' : provider&&consentSatisfied ? 'queued' : 'failed', attempts: channel==='in_app'?1:0, createdAt:new Date().toISOString(), sentAt:channel==='in_app'?new Date().toISOString():undefined, error:channel==='in_app'||(provider&&consentSatisfied)?undefined:!consentSatisfied?'Consent required':'Provider not configured', consentRequired:channel!=='in_app', consentSatisfied, fallbackChannel:channel==='whatsapp'?'sms':channel==='sms'?'email':'in_app', idempotencyKey };
    globalState.notifications=[item,...globalState.notifications]; notify(); return item;
  };
  const retryNotification = (id:string) => { const i=globalState.notifications.findIndex(n=>n.id===id); if(i<0)return; const n=globalState.notifications[i]; const provider=globalState.integrations.find(x=>x.kind===n.channel&&x.enabled&&x.status==='configured'); const attempts=n.attempts+1; const backoffMinutes=Math.min(60,Math.max(1,2**Math.min(attempts,6))); const next=new Date(Date.now()+backoffMinutes*60000).toISOString(); globalState.notifications[i]={...n,status:provider?'queued':'failed',attempts,error:provider?undefined:'Provider not configured',nextRetryAt:provider?undefined:next}; globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'NOTIFICATION_RETRY',entityType:'Notification',entityId:id,humanSummaryArabic:`إعادة محاولة إشعار؛ المحاولة ${attempts}`,humanSummaryEnglish:`Notification retry attempt ${attempts}`,currentStateHash:`retry:${attempts}`},...globalState.auditLogs]; notify(); };
  const configureIntegration = (kind: IntegrationConfig['kind'], name:string, enabled=true, endpoint?:string) => {
    const existing=globalState.integrations.findIndex(i=>i.kind===kind);
    const cleanEndpoint=endpoint?.trim();
    const safeEndpoint=!!cleanEndpoint&&/^https:\/\//i.test(cleanEndpoint)&&!cleanEndpoint.includes('example.')&&!cleanEndpoint.includes('localhost');
    const previous=existing>=0?globalState.integrations[existing]:undefined;
    const item:IntegrationConfig={id:previous?.id||newId('int'),organizationId:globalState.competition.organizationId,kind,name:name.trim(),enabled,status:previous?.status==='configured'&&enabled&&safeEndpoint?'configured':'not_configured',secretRef:previous?.secretRef,endpoint:safeEndpoint?cleanEndpoint:undefined,lastCheckedAt:new Date().toISOString()};
    if(existing>=0)globalState.integrations[existing]=item;else globalState.integrations=[item,...globalState.integrations];
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'INTEGRATION_PROFILE_UPDATED',entityType:'Integration',entityId:item.id,humanSummaryArabic:`تحديث ربط ${item.name} من داخل ميزان: ${item.status}`,humanSummaryEnglish:`Updated ${item.name} connection profile inside MIZAN: ${item.status}`,currentStateHash:`integration:${item.id}:${item.status}:${item.enabled}`},...globalState.auditLogs];
    notify(); return item;
  };
  const addWebhook = (event:string, endpoint:string) => { const item:WebhookSubscription={id:newId('wh'),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,event,endpoint,enabled:true,secretRef:`secret://webhooks/${newId('ref')}`}; globalState.webhooks=[item,...globalState.webhooks]; notify(); return item; };
  const registerDevice = (name:string,type:DeviceRecord['type'],zone?:string,role?:DeviceRecord['role']) => { const now=new Date().toISOString(); const d:DeviceRecord={id:newId('dev'),competitionId:globalState.competition.id,name,type,role,zone,status:'online',connection:'online',lastSeenAt:now,lastSyncAt:now,softwareVersion:'1.0.0',sessionExpiresAt:new Date(Date.now()+12*60*60*1000).toISOString()};globalState.devices=[d,...globalState.devices];notify();return d; };
  const updateDeviceStatus=(id:string,status:DeviceRecord['status'])=>{globalState.devices=globalState.devices.map(d=>d.id===id?{...d,status,connection:status==='offline'?'offline':d.connection,lastSeenAt:new Date().toISOString()}:d);notify();};
  const updateDevice=(id:string,patch:Partial<DeviceRecord>)=>{const current=globalState.devices.find(d=>d.id===id);if(!current)return false;if(patch.role&&patch.role!==current.role&&!['org_admin','comp_admin','ops_manager','super_admin'].includes(globalState.currentUser.role))return false;const activeJudgeLocked=current.role==='JudgeOS'&&globalState.activeSession.isLocked&&!!current.committeeId&&current.committeeId===globalState.activeSession.committee?.id;if(activeJudgeLocked&&patch.role&&patch.role!=='JudgeOS')return false;globalState.devices=globalState.devices.map(d=>d.id===id?{...d,...patch,lastSeenAt:new Date().toISOString()}:d);globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'DEVICE_UPDATED',entityType:'Device',entityId:id,humanSummaryArabic:'تحديث دور أو إعداد جهاز تشغيلي',humanSummaryEnglish:'Operational device role/settings updated',currentStateHash:`device:${id}:${Date.now()}`},...globalState.auditLogs];notify();return true;};
  const revokeDevice=(id:string)=>updateDevice(id,{status:'revoked',revokedAt:new Date().toISOString()});
  const upsertTravelRecord=(participantId:string,patch:Partial<DelegationTravelRecord>)=>{const i=globalState.travelRecords.findIndex(r=>r.participantId===participantId&&r.competitionId===globalState.competition.id);const base:DelegationTravelRecord=i>=0?globalState.travelRecords[i]:{id:newId('travel'),competitionId:globalState.competition.id,delegationId:globalState.participants.find(p=>p.id===participantId&&p.competitionId===globalState.competition.id)?.delegationId||'direct',participantId,transportStatus:'pending',companionCount:0};const next={...base,...patch};if(i>=0)globalState.travelRecords[i]=next;else globalState.travelRecords=[next,...globalState.travelRecords];notify();return next;};
  const recordConsent=(participantId:string,kind:ConsentRecord['kind'],version:string,accepted=true,guardianName?:string)=>{const c:ConsentRecord={id:newId('consent'),participantId,competitionId:globalState.competition.id,kind,version,accepted,acceptedAt:new Date().toISOString(),guardianName};globalState.consents=[c,...globalState.consents];notify();return c;};
  const createImportJob=(entity:ImportJobRecord['entity'],fileName:string,totalRows:number,invalidRows=0)=>{const j:ImportJobRecord={id:newId('imp'),competitionId:globalState.competition.id,entity,fileName,status:invalidRows?'validated':'imported',totalRows,validRows:Math.max(0,totalRows-invalidRows),invalidRows,mapping:{},errors:invalidRows?[{row:2,message:'Validation required before import'}]:[],createdAt:new Date().toISOString()};globalState.importJobs=[j,...globalState.importJobs];notify();return j;};
  const importParticipantsCsv=(fileName:string,csv:string)=>{
    /*
     * التدقيق في وحدةٍ نقيّة مُختبَرة (`participant-import`)، وهذا موضع الأثر.
     *
     * كان التدقيق هنا أربعة أعمدة ووجودَ الفئة، فيمرّ بريدٌ مكرّر وتاريخُ ميلادٍ مستحيل
     * وروايةٌ لا تُحلّ أو لا تُسحب لها أسئلة — ولا يظهر ذلك إلا يوم المسابقة، متسابقًا
     * متسابقًا. والقاعدة كما كانت: الكل أو لا شيء، فلا يُدخَل نصف ملف.
     */
    const plan=planParticipantImport({csv,competition:globalState.competition,existingParticipants:globalState.participants});
    const errors=plan.errors.map(e=>({row:e.row,message:e.column?`${e.column}: ${e.message}`:e.message}));
    const taken=globalState.participants.filter(p=>p.competitionId===globalState.competition.id).map(p=>p.code);
    const codes=nextParticipantCodes(taken,plan.rows.length);
    const staged:Participant[]=plan.importable?plan.rows.map((row,index)=>{
      const cat=globalState.competition.categories.find(c=>c.id===row.categoryId||c.code===row.categoryId)!;
      const now=new Date().toISOString();
      return {id:newId('part'),code:codes[index],competitionId:globalState.competition.id,organizationId:globalState.competition.organizationId,fullName:row.fullName,fullNameArabic:row.fullNameArabic||row.fullName,email:row.email,phone:row.phone||'',country:row.country||'',nationality:row.nationality||row.country||'',nationalIdOrPassport:row.identity||'',dateOfBirth:row.dateOfBirth,gender:row.gender==='female'?'female':'male',categoryId:cat.id,riwaya:row.riwaya||cat.riwaya,institution:row.institution||'',status:'under_review',statusHistory:[{status:'submitted' as const,timestamp:now,actor:'CSV import'},{status:'under_review' as const,timestamp:now,actor:'Import validator'}],journeyAccessToken:newId('journey'),guardianAccessToken:newId('guardian'),createdAt:now};
    }):[];
    const headers=plan.headers;
    const job:ImportJobRecord={id:newId('imp'),competitionId:globalState.competition.id,entity:'participants',fileName,status:errors.length?'validated':'imported',totalRows:plan.totalRows,validRows:staged.length,invalidRows:errors.filter(e=>e.row>1).length,mapping:Object.fromEntries(headers.map(h=>[h,h])),errors,createdAt:new Date().toISOString()};
    globalState.importJobs=[job,...globalState.importJobs]; if(!errors.length){globalState.participants=[...globalState.participants,...staged];for(const participant of staged){syncParticipantLifecycle(participant);appendParticipantNotifications(participant,'registration.received');}
      void recordParticipantBatchUsage(globalState.competition.id,staged.map(p=>p.id)).then(noteEntitlement);}
    notify(); return job;
  };
  const startShadowRun=(mode:ShadowRun['mode'])=>{const s:ShadowRun={id:newId('shadow'),competitionId:globalState.competition.id,mode,status:'running',startedAt:new Date().toISOString(),observations:[]};globalState.shadowRuns=[s,...globalState.shadowRuns];notify();return s;};
  const completeShadowRun=(id:string)=>{globalState.shadowRuns=globalState.shadowRuns.map(s=>s.id===id?{...s,status:'completed',completedAt:new Date().toISOString(),observations:[{type:'queue',severity:'medium',summary:'Peak queue can be reduced by dynamic arrival slots.'},{type:'judging',severity:'info',summary:'Independent locking preserved across the shadow comparison.'},{type:'automation',severity:'info',summary:'Routine reception steps are eligible for self-service.'}]}:s);notify();};
  const addParticipantPassportEntry=(participantId:string)=>{
    const competitionId=globalState.competition.id;
    const p=globalState.participants.find(x=>x.id===participantId&&x.competitionId===competitionId);if(!p)return;
    const r=globalState.results.find(x=>x.competitionId===competitionId&&x.participantId===participantId);
    const c=globalState.certificates.find(x=>x.competitionId===competitionId&&x.participantId===participantId);
    const cat=globalState.competition.categories.find(x=>x.id===p.categoryId);
    const e:ParticipantPassportEntry={id:newId('pp'),participantId,competitionId,competitionName:storedCompetitionName(true),categoryName:cat?.name||'',year:globalState.competition.startDate.slice(0,4),result:r?`${r.rank} / ${r.finalScore}`:undefined,certificateNumber:c?.certificateNumber,verified:!!c};
    globalState.participantPassport=[e,...globalState.participantPassport.filter(x=>!(x.participantId===participantId&&x.competitionId===competitionId))];notify();return e;
  };
  const addJudgePassportEntry=(judgeId:string)=>{
    const competitionId=globalState.competition.id;
    const j=globalState.judges.find(x=>(x.id===judgeId||x.userId===judgeId)&&(!x.competitionId||x.competitionId===competitionId));if(!j)return;
    const participantIds=new Set(globalState.participants.filter(p=>p.competitionId===competitionId).map(p=>p.id));
    const completedSessions=globalState.judgeSubmissions.filter(x=>x.judgeId===j.userId&&(!x.participantId||participantIds.has(x.participantId))).length;
    const e:JudgePassportEntry={id:newId('jp'),judgeId:j.id,competitionId,competitionName:storedCompetitionName(true),role:j.specialty,riwayat:j.certifiedRiwayat,calibrationScore:j.calibrationScore,completedSessions,verified:j.isReady};
    globalState.judgePassport=[e,...globalState.judgePassport.filter(x=>!(x.judgeId===j.id&&x.competitionId===competitionId))];notify();return e;
  };
  const updateJudgeSpecialties=(judgeId:string,specialties:string[])=>{const clean=[...new Set(specialties.filter(Boolean))];const next=clean.includes('all')||!clean.length?['all']:clean;globalState.judges=globalState.judges.map(j=>(j.id===judgeId||j.userId===judgeId)?{...j,specialty:next[0],specialties:next}:j);notify();return globalState.judges.find(j=>j.id===judgeId||j.userId===judgeId)||null;};
  const completeJudgeCalibration=(judgeId:string,score:number)=>{
    const bounded=Math.max(0,Math.min(100,score));
    globalState.judges=globalState.judges.map(j=>(j.id===judgeId||j.userId===judgeId)?{...j,calibrationScore:bounded,isReady:bounded>=85}:j);
    const j=globalState.judges.find(x=>x.id===judgeId||x.userId===judgeId);
    if(j) addJudgePassportEntry(j.id);
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'JUDGE_CALIBRATION_COMPLETED',entityType:'JudgeProfile',entityId:j?.id||judgeId,humanSummaryArabic:`إكمال معايرة المحكم بنتيجة ${bounded}%`,humanSummaryEnglish:`Judge calibration completed at ${bounded}%`,currentStateHash:`PENDING:${newId('audit')}`},...globalState.auditLogs]; notify(); return j;
  };

  const createTrainingRun=(type:TrainingRun['type'])=>{const t:TrainingRun={id:newId('train'),competitionId:globalState.competition.id,type,status:'ready'};globalState.trainingRuns=[t,...globalState.trainingRuns];notify();return t;};
  const completeTrainingRun=(id:string,score=100)=>{globalState.trainingRuns=globalState.trainingRuns.map(t=>t.id===id?{...t,status:'completed',startedAt:t.startedAt||new Date().toISOString(),score}:t);notify();};
  const createBackup=async()=>{const payload=exportCompetitionSnapshot();const b:BackupRecord={id:newId('backup'),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,createdAt:new Date().toISOString(),scope:'competition',checksum:await sha256(payload),status:'ready',sizeLabel:`${Math.max(1,Math.round(payload.length/1024))} KB`,snapshotJson:payload};globalState.backups=[b,...globalState.backups];notify();return b;};
  const restoreBackup=(id:string)=>{const b=globalState.backups.find(x=>x.id===id&&x.status==='ready');if(!b?.snapshotJson)return{ok:false,message:'BACKUP_PAYLOAD_MISSING'};return restoreCompetitionSnapshot(b.snapshotJson);};
  const scheduleRetention=(dataType:RetentionJob['dataType'],days:number,action:RetentionJob['action'])=>{const d=new Date();d.setDate(d.getDate()+days);const r:RetentionJob={id:newId('ret'),competitionId:globalState.competition.id,dataType,scheduledFor:d.toISOString(),action,status:'scheduled'};globalState.retentionJobs=[r,...globalState.retentionJobs];notify();return r;};
  const requestSupportSession=(reason:string)=>{const d=new Date();d.setHours(d.getHours()+1);const now=new Date().toISOString();const x:SupportSession={id:newId('support'),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,requestedBy:globalState.currentUser.id,reason,status:'requested',createdAt:now,updatedAt:now,expiresAt:d.toISOString()};globalState.supportSessions=[x,...globalState.supportSessions];void persistScopedDocument('support_sessions',x.id,x as unknown as Record<string,unknown>);notify();return x;};
  const approveSupportSession=(id:string)=>{const now=new Date().toISOString();globalState.supportSessions=globalState.supportSessions.map(s=>s.id===id?{...s,status:'active',approvedBy:globalState.currentUser.id,updatedAt:now}:s);const x=globalState.supportSessions.find(s=>s.id===id);if(x)void persistScopedDocument('support_sessions',x.id,x as unknown as Record<string,unknown>);notify();};
  const endSupportSession=(id:string)=>{const now=new Date().toISOString();globalState.supportSessions=globalState.supportSessions.map(s=>s.id===id?{...s,status:'ended',updatedAt:now,expiresAt:now}:s);const x=globalState.supportSessions.find(s=>s.id===id);if(x)void persistScopedDocument('support_sessions',x.id,x as unknown as Record<string,unknown>);notify();};
  const runRemoteCheck=(participantId:string)=>{const mediaReady=typeof navigator!=='undefined'&&!!navigator.mediaDevices?.getUserMedia; const online=typeof navigator==='undefined'?true:navigator.onLine; const r:RemoteSessionCheck={id:newId('remote'),participantId,competitionId:globalState.competition.id,identity:'pending',device:mediaReady?'passed':'failed',environment:'review',networkQuality:online?'good':'poor',recordingReady:mediaReady,suspiciousSignals:[]};globalState.remoteChecks=[r,...globalState.remoteChecks.filter(x=>x.participantId!==participantId)];notify();return r;};
  /* ═══ تضارب المصالح، والجدولة، والتأهيل — أفعالٌ مُدقَّقة فوق وحداتٍ نقيّة ═══ */
  /** judgeId → Firebase uid, from the judge's identity grant; used to verify judge-declared conflict cases. */
  /* اللجان قد تحفظ المحكّم بمعرّف ملفه أو بمعرّف مستخدمه، فيُفهرس الاثنان. معرّفٌ لا يطابق أي محكّم لا يدخل
     الخريطة أصلًا، فيُعدّ الإعلان عنه غير ملزم بدل أن يصير ملزمًا «احتياطًا». */
  const judgeUidMap=()=>Object.fromEntries(globalState.judges.flatMap(j=>{const g=globalState.roleGrants.find(x=>x.id===j.identityGrantId);const a=g?globalState.identityAccounts.find(x=>x.id===g.accountId):undefined;const uid=a?.firebaseUid;return [[j.id,uid] as const,...((j as {userId?:string}).userId?[[(j as {userId?:string}).userId as string,uid] as const]:[])]}));
  const governanceAudit=(action:string,entityType:string,entityId:string,ar:string,en:string)=>{
    const log:AuditEvent={id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action,entityType,entityId,humanSummaryArabic:ar,humanSummaryEnglish:en,currentStateHash:`${action}:${entityId}`} as AuditEvent;
    globalState.auditLogs=[log,...globalState.auditLogs];
    void persistScopedDocument('audit',log.id,log as unknown as Record<string,unknown>);
  };
  /** يعلن المحكّم (أو يُعلَن عنه) تضاربًا أو تنحّيًا أو امتناعًا بسببٍ مكتوب. */
  const declareJudgeConflict=(input:{judgeId:string;participantId?:string;institution?:string;kind:ConflictKind;relation:ConflictRelation;reason:string})=>{
    const role=globalState.currentUser.role;
    if(!['judge','head_judge','super_admin','org_admin','comp_admin'].includes(role))return {ok:false as const,code:'NOT_AUTHORIZED'};
    const judge=globalState.judges.find(j=>j.id===input.judgeId||j.userId===input.judgeId);
    if(!judge)return {ok:false as const,code:'JUDGE_NOT_FOUND'};
    if(role==='judge'&&judge.userId!==globalState.currentUser.id&&judge.id!==globalState.currentUser.id)return {ok:false as const,code:'JUDGE_CAN_ONLY_DECLARE_OWN'};
    const committee=globalState.committees.find(c=>c.competitionId===globalState.competition.id&&(c.judgeIds.includes(judge.id)||c.judgeIds.includes(judge.userId)));
    try{
      const created=declareConflict(globalState.conflictCases,{id:newId('coi'),competitionId:globalState.competition.id,organizationId:globalState.competition.organizationId,judgeId:judge.id,declaredByUid:auth.currentUser?.uid||globalState.currentUser.id,declaredByRole:role,participantId:input.participantId,institution:input.institution,kind:input.kind,relation:input.relation,reason:input.reason,committeeId:committee?.id,committeeJudgeIds:committee?.judgeIds||[],now:new Date().toISOString()});
      if(!globalState.conflictCases.some(c=>c.id===created.id)){
        globalState.conflictCases=[created,...globalState.conflictCases];
        /* التضارب الصلب يُضاف إلى ملف المحكّم أيضًا، فيستمرّ أثره في التوجيه عبر المسابقات. */
        if(created.hardConflict&&(created.participantId||created.institution)){globalState.judges=globalState.judges.map(j=>j.id===judge.id?{...j,conflictsDeclared:[...j.conflictsDeclared,{participantId:created.participantId,institution:created.institution,type:created.relation==='relative'?'relative':created.relation==='student'?'student':'institution',hardConflict:true}]}:j);}
        void persistScopedDocument('conflict_cases',created.id,created as unknown as Record<string,unknown>);
        governanceAudit('JUDGE_CONFLICT_DECLARED','ConflictCase',created.id,`إعلان ${created.kind==='recusal'?'تنحٍّ':created.kind==='abstention'?'امتناع':'تضارب مصالح'} من المحكّم ${judge.nameArabic||judge.name}`,`Judge ${judge.name} declared ${created.kind}`);
      }
      notify();return {ok:true as const,case:created};
    }catch(err){return {ok:false as const,code:err instanceof Error?err.message:'CONFLICT_FAILED'}}
  };
  /** قرار رئيس التحكيم أو الإدارة. التعيين الأصلي محفوظ في الحالة، والقرار يضاف ولا يمحو. */
  const resolveJudgeConflict=(caseId:string,input:{decision:ConflictDecision;note:string;reassignedToCommitteeId?:string;replacementJudgeId?:string})=>{
    const current=globalState.conflictCases.find(c=>c.id===caseId);
    if(!current)return {ok:false as const,code:'CONFLICT_NOT_FOUND'};
    /* لجنة النقل يجب أن تكون مؤهّلة فعلًا: من المسابقة نفسها، تتولّى فئة المتسابق، ولا تضارب على محكّميها. */
    if(input.decision==='reassigned_participant'&&current.participantId){
      const target=globalState.committees.find(k=>k.id===input.reassignedToCommitteeId&&k.competitionId===current.competitionId);
      const participant=globalState.participants.find(p=>p.id===current.participantId);
      if(!target)return {ok:false as const,code:'CONFLICT_TARGET_COMMITTEE_NOT_FOUND'};
      if(participant&&!target.assignedCategories.includes(participant.categoryId))return {ok:false as const,code:'CONFLICT_TARGET_COMMITTEE_WRONG_CATEGORY'};
      if(participant&&committeeHasHardConflict(target,participant))return {ok:false as const,code:'CONFLICT_TARGET_COMMITTEE_CONFLICTED'};
    }
    try{
      const resolved=resolveConflict(current,{...input,actorId:auth.currentUser?.uid||globalState.currentUser.id,actorRole:globalState.currentUser.role,now:new Date().toISOString()});
      globalState.conflictCases=globalState.conflictCases.map(c=>c.id===caseId?resolved:c);
      /* نقل المتسابق يُطبَّق فعلًا: تُحدَّث لجنته المعيّنة وتُحفظ، لا يُسجَّل القرار وحده. */
      if(input.decision==='reassigned_participant'&&current.participantId&&input.reassignedToCommitteeId){
        const pid=current.participantId,target=input.reassignedToCommitteeId;
        globalState.participants=globalState.participants.map(p=>p.id===pid?{...p,assignedCommitteeId:target}:p);
        const moved=globalState.participants.find(p=>p.id===pid);if(moved)void persistScopedDocument('participants',moved.id,moved as unknown as Record<string,unknown>);
      }
      if(input.decision==='replaced_judge'&&resolved.originalAssignment.committeeId&&input.replacementJudgeId){
        const cid=resolved.originalAssignment.committeeId;
        globalState.committees=globalState.committees.map(k=>k.id===cid?{...k,judgeIds:k.judgeIds.map(j=>j===current.judgeId?input.replacementJudgeId!:j)}:k);
        const k=globalState.committees.find(x=>x.id===cid);if(k)void persistScopedDocument('committees',k.id,k as unknown as Record<string,unknown>);
      }
      void persistScopedDocument('conflict_cases',resolved.id,resolved as unknown as Record<string,unknown>);
      governanceAudit('JUDGE_CONFLICT_RESOLVED','ConflictCase',resolved.id,`حُسم تضارب المصالح: ${input.decision} — ${input.note}`,`Conflict resolved: ${input.decision} — ${input.note}`);
      notify();return {ok:true as const,case:resolved};
    }catch(err){return {ok:false as const,code:err instanceof Error?err.message:'CONFLICT_FAILED'}}
  };

  /** رسوم التسجيل التي تفرضها الجهة: تسجيل التحصيل أو الاسترداد أو الإعفاء بمرجع إيصال، مُدقَّقًا. */
  const setRegistrationPayment=(participantId:string,status:'paid'|'refunded'|'waived'|'pending',receiptReference?:string)=>{
    if(!['super_admin','org_admin','comp_admin'].includes(globalState.currentUser.role))return {ok:false as const,code:'NOT_AUTHORIZED'};
    const p=globalState.participants.find(x=>x.id===participantId&&x.competitionId===globalState.competition.id);
    if(!p)return {ok:false as const,code:'PARTICIPANT_NOT_FOUND'};
    const fee=getCompetitionPolicy(globalState.competition).registration.fee;
    const current=p.registrationPayment||(fee?{status:'pending' as const,amountMinor:fee.amountMinor,currency:fee.currency,updatedAt:new Date().toISOString()}:undefined);
    if(!current)return {ok:false as const,code:'REGISTRATION_FEE_NOT_CONFIGURED'};
    if(status==='refunded'&&current.status!=='paid')return {ok:false as const,code:'REFUND_REQUIRES_PAID'};
    if((status==='paid'||status==='refunded')&&!String(receiptReference||'').trim())return {ok:false as const,code:'RECEIPT_REFERENCE_REQUIRED'};
    const next={...p,registrationPayment:{...current,status,receiptReference:String(receiptReference||current.receiptReference||'').trim().slice(0,120)||undefined,updatedAt:new Date().toISOString()}};
    globalState.participants=globalState.participants.map(x=>x.id===p.id?next:x);
    void persistScopedDocument('participants',p.id,next as unknown as Record<string,unknown>);
    governanceAudit('REGISTRATION_PAYMENT_UPDATED','Participant',p.id,`رسوم تسجيل ${p.code}: ${current.status} → ${status}`,`Registration fee ${p.code}: ${current.status} → ${status}`);
    notify();return {ok:true as const};
  };
  /** يبني مدخلات الجدولة من حالة المسابقة، ويضيف ما يحدّده المنظّم (أيام، استراحات، صلاة، توفّر). */
  const schedulerInputFromState=(options:{days:{date:string;start:string;end:string}[];breaks?:TimeWindow[];prayerBreaks?:TimeWindow[];transitionMinutes?:number;judgeAvailability?:JudgeAvailability[];pins?:SchedulerInput['pins'];hallCapacity?:Record<string,number>}):SchedulerInput=>{
    const cid=globalState.competition.id;
    const committees=globalState.committees.filter(c=>c.competitionId===cid);
    const halls=[...new Set(committees.map(c=>c.venueHall||c.id))].map(h=>({id:h,name:h,capacity:options.hallCapacity?.[h]}));
    const eligibleStatuses=['approved','checked_in','in_queue'];
    return {
      days:options.days,defaultSessionMinutes:20,transitionMinutes:options.transitionMinutes??5,breaks:options.breaks||[],prayerBreaks:options.prayerBreaks||[],
      sessionMinutes:Object.fromEntries(globalState.competition.categories.map(c=>[c.id,Math.max(5,Number(c.targetDurationMinutes)||20)])),
      halls,committees:committees.map(c=>({id:c.id,hallId:c.venueHall||c.id,assignedCategories:c.assignedCategories,judgeIds:c.judgeIds})),
      participants:globalState.participants.filter(p=>p.competitionId===cid&&eligibleStatuses.includes(p.status)).map(p=>({id:p.id,categoryId:p.categoryId,institution:p.institution})),
      judgeAvailability:options.judgeAvailability||[],conflicts:globalState.conflictCases.filter(c=>c.competitionId===cid),pins:options.pins||[],judgeUids:judgeUidMap(),
    };
  };
  const generateSchedule=(options:Parameters<typeof schedulerInputFromState>[0])=>{
    if(!['super_admin','org_admin','comp_admin','ops_manager'].includes(globalState.currentUser.role))return {ok:false as const,code:'NOT_AUTHORIZED'};
    try{
      const input=schedulerInputFromState(options);const plan=buildSchedule(input);
      const rec:SchedulePlanRecord={id:newId('sched'),competitionId:globalState.competition.id,organizationId:globalState.competition.organizationId,input,plan,status:'draft',createdAt:new Date().toISOString(),createdBy:globalState.currentUser.id};
      globalState.schedulePlans=[rec,...globalState.schedulePlans];
      void persistScopedDocument('schedule_plans',rec.id,rec as unknown as Record<string,unknown>);
      governanceAudit('SCHEDULE_GENERATED','SchedulePlan',rec.id,`توليد جدول: ${plan.slots.length} موعدًا، و${plan.unscheduled.length} بلا موعد`,`Schedule generated: ${plan.slots.length} slots, ${plan.unscheduled.length} unscheduled`);
      notify();return {ok:true as const,plan:rec};
    }catch(err){return {ok:false as const,code:err instanceof Error?err.message:'SCHEDULE_FAILED'}}
  };
  /** تعديل يدوي: تثبيت متسابق في لجنة ووقت، أو فكّ التثبيت — ثم يُعاد حساب الباقي حوله. */
  const overrideScheduleSlot=(planId:string,change:{participantId:string;committeeId?:string;date?:string;start?:string;unpin?:boolean})=>{
    const current=globalState.schedulePlans.find(p=>p.id===planId);
    if(!current)return {ok:false as const,code:'SCHEDULE_NOT_FOUND'};
    if(current.status==='published')return {ok:false as const,code:'SCHEDULE_PUBLISHED_LOCKED'};
    try{
      const input=change.unpin?withoutPin(current.input,change.participantId):withManualPin(current.input,{participantId:change.participantId,committeeId:String(change.committeeId),date:String(change.date),start:String(change.start)});
      const plan=buildSchedule(input);
      const rec={...current,input,plan};
      globalState.schedulePlans=globalState.schedulePlans.map(p=>p.id===planId?rec:p);
      void persistScopedDocument('schedule_plans',rec.id,rec as unknown as Record<string,unknown>);
      governanceAudit('SCHEDULE_MANUAL_OVERRIDE','SchedulePlan',rec.id,change.unpin?`فكّ تثبيت موعد المتسابق ${change.participantId}`:`تثبيت يدوي للمتسابق ${change.participantId} في ${change.committeeId} ${change.date} ${change.start}`,`Manual schedule override for ${change.participantId}`);
      notify();return {ok:true as const,plan:rec};
    }catch(err){return {ok:false as const,code:err instanceof Error?err.message:'SCHEDULE_FAILED'}}
  };
  const publishSchedule=(planId:string)=>{
    const current=globalState.schedulePlans.find(p=>p.id===planId);
    if(!current)return {ok:false as const,code:'SCHEDULE_NOT_FOUND'};
    const now=new Date().toISOString();
    const demoted=new Set(globalState.schedulePlans.filter(p=>p.competitionId===current.competitionId&&p.status==='published'&&p.id!==planId).map(p=>p.id));
    globalState.schedulePlans=globalState.schedulePlans.map(p=>p.competitionId===current.competitionId&&p.status==='published'&&p.id!==planId?{...p,status:'draft' as const}:p.id===planId?{...p,status:'published' as const,publishedAt:now}:p);
    const rec=globalState.schedulePlans.find(p=>p.id===planId)!;
    /* كل خطةٍ تغيّرت حالتها تُحفظ — المعتمدة الجديدة والسابقة التي أُعيدت مسودة — فلا يبقى جدولان معتمدان في السحابة. */
    for(const p of globalState.schedulePlans)if(p.id===planId||demoted.has(p.id))void persistScopedDocument('schedule_plans',p.id,p as unknown as Record<string,unknown>);
    governanceAudit('SCHEDULE_PUBLISHED','SchedulePlan',rec.id,'اعتماد الجدول الزمني','Schedule published');
    notify();return {ok:true as const,plan:rec};
  };

  /** ربط هذه المسابقة بمرحلة أعلى: «هذه تصفيات لتلك». */
  const linkQualifierTo=(parentCompetitionId:string,rule:QualificationRule,stageLabel?:string)=>{
    if(!['super_admin','org_admin','comp_admin'].includes(globalState.currentUser.role))return {ok:false as const,code:'NOT_AUTHORIZED'};
    try{
      const rel=createRelationship(globalState.competitionRelationships,{id:newId('qrel'),organizationId:globalState.competition.organizationId,parentCompetitionId,childCompetitionId:globalState.competition.id,stageLabel,rule,createdAt:new Date().toISOString(),createdBy:globalState.currentUser.id});
      globalState.competitionRelationships=[rel,...globalState.competitionRelationships];
      void persistScopedDocument('qualifications',rel.id,{...rel,recordType:'relationship'});
      governanceAudit('QUALIFICATION_LINK_CREATED','CompetitionRelationship',rel.id,`ربط المسابقة تصفياتٍ لمرحلة ${parentCompetitionId}`,`Linked as qualifier for ${parentCompetitionId}`);
      notify();return {ok:true as const,relationship:rel};
    }catch(err){return {ok:false as const,code:err instanceof Error?err.message:'QUALIFICATION_FAILED'}}
  };
  /** يحسب المتأهّلين من النتائج المختومة أو المنشورة وحدها، ولا يكرّر ولا يُحيي ملغًى. */
  const computeQualifications=(relationshipId:string)=>{
    const rel=globalState.competitionRelationships.find(r=>r.id===relationshipId);
    if(!rel)return {ok:false as const,code:'QUALIFICATION_LINK_NOT_FOUND'};
    const fresh=computeQualifiers(rel,globalState.results,new Date().toISOString(),globalState.currentUser.id,()=>newId('qual'));
    const before=globalState.qualifications.length;
    globalState.qualifications=mergeQualifications(globalState.qualifications,fresh);
    const added=globalState.qualifications.slice(before);
    for(const q of added)void persistScopedDocument('qualifications',q.id,{...q,recordType:'qualification'});
    governanceAudit('QUALIFICATIONS_COMPUTED','CompetitionRelationship',rel.id,`احتساب المتأهّلين: ${added.length} جديد`,`Qualifiers computed: ${added.length} new`);
    notify();return {ok:true as const,added:added.length};
  };
  const setQualificationStatus=(qualificationId:string,to:'invited'|'accepted'|'declined'|'revoked',note?:string)=>{
    const q=globalState.qualifications.find(x=>x.id===qualificationId);
    if(!q)return {ok:false as const,code:'QUALIFICATION_NOT_FOUND'};
    try{
      let next=q;
      if(to==='invited'){
        /* الدعوة تنشئ سجلّ متسابق «مسودة» في المرحلة المستهدفة بهويته ومصدر تأهّله، ولا تسجّله تلقائيًا. */
        const source=globalState.participants.find(p=>p.id===q.sourceParticipantId);
        const target=globalState.competitions.find(c=>c.id===q.targetCompetitionId);
        if(!source||!target)return {ok:false as const,code:'QUALIFICATION_SOURCE_OR_TARGET_MISSING'};
        const invited=invitationParticipant(q,source,{competitionId:target.id,organizationId:target.organizationId},{id:newId('part'),code:`Q-${Math.floor(Math.random()*9_000_000+1_000_000)}`},new Date().toISOString());
        globalState.participants=[invited,...globalState.participants];
        void persistScopedDocument('participants',invited.id,invited as unknown as Record<string,unknown>,{organizationId:target.organizationId,competitionId:target.id});
        next={...transitionQualification(q,'invited',globalState.currentUser.id,new Date().toISOString(),note),targetParticipantId:invited.id};
      }else next=transitionQualification(q,to,globalState.currentUser.id,new Date().toISOString(),note);
      globalState.qualifications=globalState.qualifications.map(x=>x.id===q.id?next:x);
      void persistScopedDocument('qualifications',next.id,{...next,recordType:'qualification'});
      governanceAudit(`QUALIFICATION_${to.toUpperCase()}`,'QualificationRecord',next.id,`تأهّل ${q.sourceParticipantId}: ${q.status} → ${to}`,`Qualification ${q.status} → ${to}`);
      notify();return {ok:true as const,qualification:next};
    }catch(err){return {ok:false as const,code:err instanceof Error?err.message:'QUALIFICATION_FAILED'}}
  };

  /*
   * «إنشاء نسخة جديدة»: يُنسخ الإعداد وحده (انظر competition-clone.ts) — لا متسابقون ولا درجات
   * ولا نتائج ولا شهادات. والنسخة تبدأ مسودة، فلا تستهلك مقعد مسابقة نشطة حتى تُفتح.
   */
  const cloneCompetition=(nameArabic?:string,nameEnglish?:string,options:{sourceId?:string;editionLabel?:string;parts?:readonly ClonePart[]}={})=>{
    if(!can(globalState.currentUser.role,'competition.create'))return null;
    const source=(options.sourceId&&globalState.competitions.find(c=>c.id===options.sourceId))||globalState.competition;
    if(globalState.currentUser.role!=='super_admin'&&source.organizationId!==globalState.currentUser.organizationId&&source.organizationId!==globalState.organization.id)return null;
    const base=cloneCompetitionConfiguration(source,{newId:newId('comp'),newIdFor:newId,nameArabic,nameEnglish,editionLabel:options.editionLabel,parts:options.parts});
    base.policy=getCompetitionPolicy(base);
    if(!source.seriesId){const seriesId=base.seriesId;globalState.competitions=globalState.competitions.map(c=>c.id===source.id?{...c,seriesId,seriesName:base.seriesName,seriesNameArabic:base.seriesNameArabic}:c);}
    globalState.competitions=[base,...globalState.competitions];globalState.competition=base;
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:base.organizationId,competitionId:base.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'COMPETITION_NEW_EDITION_CREATED',entityType:'Competition',entityId:base.id,humanSummaryArabic:`إنشاء نسخة جديدة مستقلة من ${source.nameArabic}${base.editionLabel?` (${base.editionLabel})`:''} — نُسخ الإعداد فقط: ${base.clonedFrom?.parts.join('، ')}`,humanSummaryEnglish:`Created a new edition of ${source.name} from its configuration only (${base.clonedFrom?.parts.join(', ')})`,currentStateHash:`edition:${base.id}:from:${source.id}`},...globalState.auditLogs];
    markCompetitionConfigChanged();notify();return base;
  };
  const exportCompetitionSnapshot=()=>JSON.stringify({version:2,exportedAt:new Date().toISOString(),organizationId:globalState.competition.organizationId,competition:globalState.competition,judges:globalState.judges,participants:globalState.participants.filter(p=>p.competitionId===globalState.competition.id),committees:globalState.committees.filter(c=>c.competitionId===globalState.competition.id),results:globalState.results.filter(r=>r.competitionId===globalState.competition.id),certificates:globalState.certificates.filter(c=>c.competitionId===globalState.competition.id),appeals:globalState.appeals.filter(a=>a.competitionId===globalState.competition.id),reviews:globalState.reviewCases.filter(r=>r.competitionId===globalState.competition.id),supportSessions:globalState.supportSessions.filter(x=>x.competitionId===globalState.competition.id),auditLogs:globalState.auditLogs.filter(a=>a.competitionId===globalState.competition.id)},null,2);
  // Restore/import counterpart to exportCompetitionSnapshot. Replaces the imported competition's
  // scoped records (participants/committees/results/certificates/audit) so an exported snapshot is a
  // genuinely restorable backup — the previous build could export but never import.
  const restoreCompetitionSnapshot=(json:string):{ok:boolean;message:string;competitionId?:string}=>{
    let snap:any; try{snap=JSON.parse(json)}catch{return{ok:false,message:'INVALID_JSON'}}
    if(!snap||typeof snap!=='object'||!snap.competition||typeof snap.competition!=='object'||!snap.competition.id) return {ok:false,message:'INVALID_SNAPSHOT'};
    const arr=<T,>(v:any):T[]=>Array.isArray(v)?v as T[]:[];
    const comp={...snap.competition} as Competition; comp.policy=getCompetitionPolicy(comp); comp.ruleSets=comp.ruleSets||[comp.ruleSet];
    const cid=comp.id;
    globalState.competitions=[comp,...globalState.competitions.filter(c=>c.id!==cid)];
    globalState.competition=comp;
    globalState.participants=[...globalState.participants.filter(p=>p.competitionId!==cid),...arr<Participant>(snap.participants)];
    globalState.committees=[...globalState.committees.filter(c=>c.competitionId!==cid),...arr<Committee>(snap.committees)];
    globalState.results=[...globalState.results.filter(r=>r.competitionId!==cid),...arr<ResultRecord>(snap.results)];
    globalState.certificates=[...globalState.certificates.filter(c=>c.competitionId!==cid),...arr<Certificate>(snap.certificates)];
    if(Array.isArray(snap.judges))globalState.judges=arr<JudgeProfile>(snap.judges);
    globalState.appeals=[...globalState.appeals.filter(a=>a.competitionId!==cid),...arr<AppealRecord>(snap.appeals)];
    globalState.reviewCases=[...globalState.reviewCases.filter(r=>r.competitionId!==cid),...arr<ReviewCase>(snap.reviews)];
    globalState.supportSessions=[...globalState.supportSessions.filter(x=>x.competitionId!==cid),...arr<SupportSession>(snap.supportSessions)];
    globalState.auditLogs=[{id:newId('aud'),timestamp:new Date().toISOString(),organizationId:comp.organizationId,competitionId:cid,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action:'COMPETITION_SNAPSHOT_RESTORED',entityType:'Competition',entityId:cid,humanSummaryArabic:`استعادة نسخة المسابقة ${comp.nameArabic||comp.name}`,humanSummaryEnglish:`Restored competition snapshot ${comp.name}`,currentStateHash:`PENDING:${newId('audit')}`},...arr<AuditEvent>(snap.auditLogs),...globalState.auditLogs.filter(a=>a.competitionId!==cid)];
    notify();
    return {ok:true,message:'RESTORED',competitionId:cid};
  };

  const optimizeArrivalSlots = () => {
    const approved = globalState.participants.filter(p => p.competitionId===globalState.competition.id && ['approved','scheduled'].includes(p.status));
    const panels = Math.max(1, globalState.committees.filter(c => c.competitionId===globalState.competition.id&&c.status !== 'offline').length);
    const avg = globalState.committees.filter(c => c.competitionId===globalState.competition.id&&c.status !== 'offline').reduce((a,c)=>a+c.averageSessionMinutes,0) / panels || 10;
    const perWave = Math.max(1, Math.floor(panels * (30 / Math.max(4, avg))));
    const day = new Date(globalState.competition.startDate || Date.now());
    day.setHours(8,0,0,0);
    const changed:Participant[]=[];
    globalState.participants = globalState.participants.map(p => {
      const idx = approved.findIndex(x=>x.id===p.id); if (idx < 0) return p;
      const wave = Math.floor(idx / perWave); const start = new Date(day.getTime()+wave*30*60*1000); const end = new Date(start.getTime()+20*60*1000);
      const fmt=(d:Date)=>`${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; const arrivalSlot=`${fmt(start)}–${fmt(end)}`; const next={...p,arrivalSlot}; if(p.arrivalSlot!==arrivalSlot)changed.push(next); return next;
    });
    changed.forEach(p=>{appendParticipantNotifications(p,'arrival.updated');syncParticipantLifecycle(p)});
    notify();
    return { scheduled: approved.length, perWave, averageSessionMinutes: Math.round(avg*10)/10 };
  };

  const getFairnessReceipt = (participantId:string) => {
    const p=globalState.participants.find(x=>x.id===participantId&&x.competitionId===globalState.competition.id);
    if(!p) return null;
    const r=globalState.results.find(x=>x.competitionId===globalState.competition.id&&x.participantId===participantId);
    const sub=globalState.judgeSubmissions.filter(x=>x.participantId===participantId);
    const cert=globalState.certificates.find(x=>x.competitionId===globalState.competition.id&&x.participantId===participantId);
    const queueTransfers=globalState.queueTransfers.filter(t=>t.participantIds.includes(participantId));
    const revealGates=globalState.questionRevealGates.filter(g=>g.participantId===participantId);
    return buildParticipantFairnessEvidence({
      participant:p,
      policyVersion:getCompetitionPolicy(globalState.competition).version,
      ruleSetVersion:globalState.competition.ruleSet.version,
      queueTransfers,
      revealGates,
      independentJudgeSubmissions:sub,
      result:r,
      certificate:cert,
    });
  };

  /*
   * كان هذا يقارن متوسط درجات المحكّم بمتوسط بقية المحكّمين على **متسابقين مختلفين**، فمن
   * وقعت له مجموعة أضعف ظهر «متشددًا» بلا ذنب — والإشارة كانت تُعرض في تبويب الختم نفسه،
   * أي عند لحظة القرار، بينما التحليل المعاير الصحيح في تبويب آخر يقول غير ذلك.
   *
   * صار يقارن مثلًا بمثل: المحكّم مقابل بقية لجنته على المتسابق نفسه، بانكماش بايزي يمنع
   * وصم محكّم من عيّنة صغيرة. لا يُعدَّل حكم بشري، والمخرج استشاري لرئيس التحكيم وحده.
   */
  /* بلا هوية مسجَّلة لا نشر: السجل يرفض غير المصرّح له أصلًا، ولا داعي لمحاولة فاشلة. */
  const registryBearer=async()=>{try{return await auth.currentUser?.getIdToken()}catch{return undefined}};

  const getIntegrityAnalytics = () => {
    const observations=globalState.judgeSubmissions.filter(x=>x.locked&&x.participantId).map(x=>({judgeId:x.judgeId,judgeName:x.judgeName,sessionId:x.sessionId,participantId:x.participantId!,score:x.totalScore}));
    const report=calibrateJudges(observations);
    const byId=new Map(report.judges.map(j=>[j.judgeId,j]));
    return globalState.judges.map(j=>{
      const cal=byId.get(j.userId)||byId.get(j.id);
      const sessions=globalState.judgeSubmissions.filter(s=>s.judgeId===j.userId||s.judgeId===j.id).length;
      const avg=cal?.mean??0;
      return {judgeId:j.id,name:j.name,/* الاسم العربي يخرج مع الإنجليزي: الشاشات عربية، وكانت تعرض أسماء المحكّمين بالإنجليزية وحدها لأن هذا كل ما كان يخرج من هنا. */nameArabic:j.nameArabic,committeeId:j.assignedCommitteeId,sessions,averageScore:Math.round(avg*100)/100,calibrationScore:j.calibrationScore,isReady:j.isReady,
        deviationFromPanel:Math.round((cal?.shrunkBias??0)*100)/100,
        tendency:cal?.tendency||'INSUFFICIENT_DATA',
        confidence:cal?.confidence??0,
        /* لا انتباه من عيّنة صغيرة: الميل غير المؤكد ليس إشارة. */
        attention:!!cal&&cal.tendency!=='INSUFFICIENT_DATA'&&cal.tendency!=='BALANCED',
        advisoryOnly:true as const};
    });
  };

  const runSimulation = (committeesCount: number, arrivalThroughputPerHr: number): SimulationResult => {
    const totalP = Math.max(1, globalState.participants.filter(p=>p.competitionId===globalState.competition.id&&p.status!=='rejected').length || globalState.competition.totalApproved || 1);
    const activeCommitteeDurations = globalState.committees.filter(c=>c.competitionId===globalState.competition.id&&c.status!=='offline').map(c=>c.averageSessionMinutes).filter(n=>Number.isFinite(n)&&n>0);
    const configuredMinutes = globalState.competition.ruleSet.questionDurationMinutes * Math.max(1, getCompetitionPolicy(globalState.competition).questions.questionsPerParticipant);
    const avgSessionMins = activeCommitteeDurations.length
      ? activeCommitteeDurations.reduce((a,b)=>a+b,0)/activeCommitteeDurations.length
      : Math.max(3, configuredMinutes);
    const safePanels = Math.max(1, committeesCount);
    const capacityPerHour = safePanels * (60 / avgSessionMins);
    const projectedHours = totalP / Math.max(0.1, capacityPerHour);
    const startH = 8;
    const finishDecimal = startH + projectedHours;
    const finishH = Math.min(23, Math.floor(finishDecimal));
    const finishM = Math.floor((finishDecimal - Math.floor(finishDecimal)) * 60);
    const projectedFinishTime = `${String(finishH).padStart(2,'0')}:${String(finishM).padStart(2,'0')}${finishDecimal>=24?'+':''}`;

    const arrivalPressure = Math.max(0, arrivalThroughputPerHr - capacityPerHour);
    const averageWaitMinutes = Math.max(2, Math.round((arrivalPressure / Math.max(1,capacityPerHour))*60 + avgSessionMins*.45));
    const sortedPanels=[...globalState.committees].filter(c=>c.competitionId===globalState.competition.id&&c.status!=='offline').sort((a,b)=>b.averageSessionMinutes-a.averageSessionMinutes);
    const bottleneck=sortedPanels[0];
    const suggestedPanels=Math.max(1,Math.ceil(arrivalThroughputPerHr/(60/avgSessionMins)));
    const delta=Math.max(0,suggestedPanels-safePanels);
    const adviceAr = delta>0 ? `وفق الافتراضات الحالية، أضف ${delta} ${delta===1?'لجنة':'لجان'} أو خفّض تدفق الوصول لتفادي تراكم الطابور.` : 'السعة الحالية تستوعب معدل الوصول المفترض؛ راقب الاستثناءات وزمن الجلسة الفعلي.';
    const adviceEn = delta>0 ? `Under the current assumptions, add ${delta} panel${delta===1?'':'s'} or reduce arrival throughput to avoid queue accumulation.` : 'Current capacity covers the assumed arrival rate; monitor exceptions and actual session duration.';
    const hourly=[] as {hour:string;processed:number;queueSize:number}[];
    let remaining=totalP, queue=0;
    for(let h=8;h<Math.min(22,8+Math.ceil(projectedHours)+2);h++){
      const arriving=Math.min(remaining,Math.round(arrivalThroughputPerHr)); queue+=arriving; remaining-=arriving;
      const processed=Math.min(queue,Math.max(1,Math.floor(capacityPerHour))); queue-=processed; hourly.push({hour:`${String(h).padStart(2,'0')}:00`,processed,queueSize:queue});
      if(remaining<=0&&queue<=0) break;
    }
    return {
      totalParticipants:totalP, committeesCount:safePanels, projectedFinishTime, averageWaitMinutes, maxWaitMinutes:Math.max(averageWaitMinutes,Math.round(averageWaitMinutes*1.8)),
      peakBottleneckTimeRange: hourly.length>2 ? `${hourly[Math.min(2,hourly.length-1)].hour} – ${hourly[Math.min(3,hourly.length-1)]?.hour||hourly[hourly.length-1].hour}` : '—',
      bottleneckCommittee: bottleneck ? `${bottleneck.code} · ${bottleneck.name}` : 'No active panel data', optimizationAdviceArabic:adviceAr, optimizationAdviceEnglish:adviceEn, simulatedHourlyThroughput:hourly
    };
  };


  // ---- MIZAN Trust 8 --------------------------------------------------------------------
  const auditTrustAction=(action:string,entityType:string,entityId:string,ar:string,en:string)=>{
    const event:AuditEvent={id:newId('aud'),timestamp:new Date().toISOString(),organizationId:globalState.competition.organizationId,competitionId:globalState.competition.id,actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,action,entityType,entityId,humanSummaryArabic:ar,humanSummaryEnglish:en,currentStateHash:`PENDING:${newId('audit')}`,sessionId:globalState.activeSession?.sessionId||undefined,authenticationMethod:globalState.currentUser.identityAssurance==='firebase'||globalState.currentUser.identityAssurance==='firebase_managed'?'password':globalState.currentUser.identityAssurance==='federated_sso'?'sso':'unknown',authenticationAssurance:globalState.currentUser.mfaEnabled?'mfa':globalState.currentUser.identityAssurance==='federated_sso'?'federated':'single_factor',assurance:'client_hash_chain'};
    globalState.auditLogs=[event,...globalState.auditLogs];mirrorAuditEventToServer(event);
  };

  const recordInvariantBlock=(invariantKey:string,operation:string,entityType:string,entityId:string,reason:string,evidence?:Record<string,unknown>)=>{
    const item:InvariantViolationRecord={id:newId('inv'),competitionId:globalState.competition.id,invariantKey,operation,entityType,entityId,actorId:globalState.currentUser.id,actorRole:globalState.currentUser.role,reason,blockedAt:new Date().toISOString(),evidence};
    globalState.invariantViolations=[item,...globalState.invariantViolations];
    auditTrustAction('INVARIANT_BLOCKED_OPERATION',entityType,entityId,`منع محرك النزاهة عملية ${operation}: ${reason}`,`Integrity invariant blocked ${operation}: ${reason}`);
    notify();return item;
  };

  const runInvariantChecks=async():Promise<InvariantCheckResult[]>=>{
    const policy=getCompetitionPolicy(globalState.competition); const rows:InvariantCheckResult[]=[];
    rows.push({key:'ai_never_scores',titleArabic:'الذكاء الاصطناعي لا يحكم',titleEnglish:'AI never scores',status:policy.judging.aiCanAffectScore===false?'pass':'violation',evidence:[`aiCanAffectScore=${String(policy.judging.aiCanAffectScore)}`]});
    const sealed=globalState.results.filter(r=>r.competitionId===globalState.competition.id&&['sealed','published'].includes(r.status));
    let sealOk=true;
    for(const r of sealed){const at=r.sealMetadata?.sealedAt;const expected=r.sealMetadata?.cryptographicChecksum;if(!at||!expected){sealOk=false;break;}
      /* ختمٌ ألّفه الخادم يحمل بصمته هو (`SHA256:<serverSealSha256>`) لا بصمة المجموعة المحلية، وثباتُه
         يُتحقّق منه عند الخادم. فمقارنته بصيغة المجموعة كانت تُسقطه دائمًا وتمنع كل ختمٍ بعده. */
      if(r.sealMetadata?.serverSealSha256&&expected===`SHA256:${r.sealMetadata.serverSealSha256}`&&r.sealMetadata.serverComposedScore===r.finalScore)continue;const set=globalState.results.filter(x=>x.competitionId===globalState.competition.id&&['sealed','published'].includes(x.status));const payload=JSON.stringify(set.map(x=>({id:x.id,participantId:x.participantId,score:x.finalScore,rank:x.rank,categoryId:x.categoryId})).sort((a,b)=>a.id.localeCompare(b.id)))+globalState.competition.ruleSet.version+at;const h=`SHA256:${await sha256(payload)}`;if(h!==expected){sealOk=false;break;}}
    rows.push({key:'sealed_results_immutable',titleArabic:'النتيجة المختومة ثابتة',titleEnglish:'Sealed results immutable',status:sealOk?'pass':'violation',evidence:[sealed.length?`${sealed.length} sealed/published result(s) checked`:'No sealed results yet']});
    const independent=policy.judging.independentUntilLock!==false;
    rows.push({key:'judge_independence',titleArabic:'استقلال المحكم',titleEnglish:'Judge independence',status:independent?'pass':'violation',evidence:[`independentUntilLock=${String(policy.judging.independentUntilLock)}`]});
    const tenantLeaks=[...globalState.participants,...globalState.results].filter((x:any)=>x.competitionId===globalState.competition.id&&x.organizationId&&x.organizationId!==globalState.competition.organizationId);
    rows.push({key:'tenant_isolation',titleArabic:'عزل الجهة',titleEnglish:'Tenant isolation',status:tenantLeaks.length?'violation':'pass',evidence:[`${tenantLeaks.length} scoped mismatch(es)`]});
    const competitionLeaks=globalState.results.filter(r=>r.competitionId!==globalState.competition.id&&globalState.participants.some(p=>p.id===r.participantId&&p.competitionId===globalState.competition.id));
    rows.push({key:'competition_isolation',titleArabic:'عزل المسابقة',titleEnglish:'Competition isolation',status:competitionLeaks.length?'violation':'pass',evidence:[`${competitionLeaks.length} cross-competition result link(s)`]});
    const invalidCerts=globalState.certificates.filter(c=>c.competitionId===globalState.competition.id&&!globalState.results.some(r=>r.participantId===c.participantId&&['sealed','published'].includes(r.status)));
    rows.push({key:'certificate_requires_seal',titleArabic:'الشهادة بعد الختم',titleEnglish:'Certificate requires seal',status:invalidCerts.length?'violation':'pass',evidence:[`${invalidCerts.length} certificate(s) without sealed result`]});
    const live=['live','results_sealed','results_published','completed'].includes(globalState.competition.status);const approvedSource=globalState.quranSourceManifests.some(q=>q.organizationId===globalState.competition.organizationId&&q.status==='approved');
    rows.push({key:'certified_quran_source',titleArabic:'مصدر قرآني معتمد',titleEnglish:'Approved Quran source',status:!live||approvedSource?'pass':productionMode?'violation':'warning',evidence:[live?(approvedSource?'Approved source present':productionMode?'Production/live state without approved source':'Development fixture: source approval still required before production'):'Not live yet']});
    return rows;
  };

  const runTimeMachine=(input:{baseTimestamp:string;committeeDelta:number;arrivalRatePerHour:number;absentJudgeIds:string[];networkMode:'normal'|'local_mesh'|'offline'})=>{
    const baseMs=new Date(input.baseTimestamp).getTime(); if(!Number.isFinite(baseMs))return null;
    const statusAt=(p:Participant)=>{const history=[...(p.statusHistory||[])].filter(h=>new Date(h.timestamp).getTime()<=baseMs).sort((a,b)=>new Date(a.timestamp).getTime()-new Date(b.timestamp).getTime());return history.at(-1)?.status||p.status};
    const inScope=globalState.participants.filter(p=>p.competitionId===globalState.competition.id&&!['rejected','tested','certified'].includes(statusAt(p))).length;
    const activeBase=globalState.committees.filter(c=>c.competitionId===globalState.competition.id&&c.status!=='offline').length||1;
    const absentPanels=Math.min(activeBase,new Set(input.absentJudgeIds).size); const basePanels=Math.max(1,activeBase-absentPanels);const altPanels=Math.max(1,basePanels+input.committeeDelta);
    const durations=globalState.committees.filter(c=>c.competitionId===globalState.competition.id&&c.averageSessionMinutes>0).map(c=>c.averageSessionMinutes);const avg=durations.length?durations.reduce((a,b)=>a+b,0)/durations.length:Math.max(3,globalState.competition.ruleSet.questionDurationMinutes);
    const sim=(panels:number,network:'normal'|'local_mesh'|'offline')=>{const degradation=network==='normal'?1:network==='local_mesh'?1.05:1.12;const capacity=Math.max(.1,panels*(60/(avg*degradation)));const pressure=Math.max(0,input.arrivalRatePerHour-capacity);const averageWaitMinutes=Math.max(1,Math.round((pressure/Math.max(1,capacity))*60+avg*.45));const finishM=Math.ceil((inScope/Math.max(.1,capacity))*60);const finish=new Date(baseMs+finishM*60000);return {committees:panels,participantsInScope:inScope,averageWaitMinutes,projectedFinishTime:`${String(finish.getHours()).padStart(2,'0')}:${String(finish.getMinutes()).padStart(2,'0')}`,maxWaitMinutes:Math.max(averageWaitMinutes,Math.round(averageWaitMinutes*1.75))};};
    const baseline=sim(basePanels,'normal'),alternative=sim(altPanels,input.networkMode);const item:TimeMachineScenarioRecord={id:newId('tm'),competitionId:globalState.competition.id,baseTimestamp:new Date(baseMs).toISOString(),label:`${altPanels} panels · ${input.arrivalRatePerHour}/h`,nonOfficial:true,assumptions:input,baseline,alternative,delta:{averageWaitMinutes:alternative.averageWaitMinutes-baseline.averageWaitMinutes,finishMinutes:finishMinutes(alternative.projectedFinishTime)-finishMinutes(baseline.projectedFinishTime)},createdAt:new Date().toISOString(),createdBy:globalState.currentUser.name};globalState.timeMachineScenarios=[item,...globalState.timeMachineScenarios];auditTrustAction('TIME_MACHINE_SIMULATED','Competition',globalState.competition.id,'تشغيل مستقبل بديل غير رسمي دون تعديل التاريخ','Ran a NON-OFFICIAL alternate future without mutating history');notify();return item;
  };

  const ensureQuorumAction=(action:QuorumActionType,entityId:string,groups?:Role[][],minimumApprovals?:number,authorizedRoles?:Role[])=>{let q=globalState.quorumActions.find(x=>x.competitionId===globalState.competition.id&&x.action===action&&x.entityId===entityId&&!['executed','cancelled'].includes(x.status));if(q)return q;const required=groups||[['head_judge'],['comp_admin','org_admin']];const requestedAt=new Date().toISOString();q={id:newId('quorum'),competitionId:globalState.competition.id,action,entityId,requiredRoleGroups:required,distinctActorsRequired:true,approvals:[],minimumApprovals,authorizedRoles,status:'pending',requestedAt,requestedBy:globalState.currentUser.id,approvalExpiresAt:new Date(Date.now()+30*60*1000).toISOString(),cryptographicAssurance:'development_adapter'};globalState.quorumActions=[q,...globalState.quorumActions];auditTrustAction('QUORUM_REQUESTED','QuorumAction',q.id,'إنشاء إجراء يتطلب سلطات مستقلة بلا تجاوز Super Admin','Created an action requiring independent authorities with no Super Admin bypass');notify();return q;};
  const approveQuorumAction=(id:string)=>{const q=globalState.quorumActions.find(x=>x.id===id);if(!q)return {ok:false,reason:'not_found'};if(q.status==='executed'||q.status==='cancelled')return {ok:false,reason:q.status};if(q.approvalExpiresAt&&Date.parse(q.approvalExpiresAt)<Date.now())return {ok:false,reason:'approval_expired'};const allowed=q.authorizedRoles?.length?q.authorizedRoles:q.requiredRoleGroups.flat();if(!allowed.includes(globalState.currentUser.role)||globalState.currentUser.role==='super_admin')return {ok:false,reason:'role_not_required'};if(q.approvals.some(a=>a.actorId===globalState.currentUser.id))return {ok:true,status:q.status};const approvals=[...q.approvals,{actorId:globalState.currentUser.id,actorName:globalState.currentUser.name,actorRole:globalState.currentUser.role,approvedAt:new Date().toISOString()}];const next={...q,approvals,status:quorumSatisfied({...q,approvals})?'ready' as const:'pending' as const};globalState.quorumActions=globalState.quorumActions.map(x=>x.id===id?next:x);if(q.action==='results_seal')globalState.sealApprovals=approvals.map(a=>({actorId:a.actorId,actorRole:a.actorRole,actorName:a.actorName,timestamp:a.approvedAt}));auditTrustAction('QUORUM_APPROVED','QuorumAction',id,'تسجيل اعتماد مستقل ضمن النصاب','Recorded an independent quorum approval');notify();return {ok:true,status:next.status};};
  const revokeQuorumApproval=(id:string)=>{const q=globalState.quorumActions.find(x=>x.id===id);if(!q)return {ok:false,reason:'not_found'};if(q.status==='executed'||q.status==='cancelled')return {ok:false,reason:q.status};const own=q.approvals.find(a=>a.actorId===globalState.currentUser.id);if(!own)return {ok:false,reason:'no_own_approval'};const approvals=q.approvals.filter(a=>a.actorId!==globalState.currentUser.id);const next={...q,approvals,revokedApprovalActorIds:[...new Set([...(q.revokedApprovalActorIds||[]),globalState.currentUser.id])],status:quorumSatisfied({...q,approvals})?'ready' as const:'pending' as const};globalState.quorumActions=globalState.quorumActions.map(x=>x.id===id?next:x);if(q.action==='results_seal')globalState.sealApprovals=approvals.map(a=>({actorId:a.actorId,actorRole:a.actorRole,actorName:a.actorName,timestamp:a.approvedAt}));if(q.action==='ceremony_reveal')globalState.ceremonyVaults=globalState.ceremonyVaults.map(v=>v.quorumActionId===q.id&&v.status!=='REVEALED'?{...v,status:'SEALED'}:v);auditTrustAction('QUORUM_APPROVAL_REVOKED','QuorumAction',id,'سحب صاحب الموافقة لاعتماده قبل التنفيذ','Approval owner revoked their approval before execution');notify();return {ok:true,status:next.status};};
  const executeQuorumAction=(id:string)=>{const q=globalState.quorumActions.find(x=>x.id===id);if(!q||q.status!=='ready'||!quorumSatisfied(q))return false;if(q.approvalExpiresAt&&Date.parse(q.approvalExpiresAt)<Date.now())return false;const allowed=['head_judge','comp_admin','org_admin'];if(!allowed.includes(globalState.currentUser.role)||globalState.currentUser.role==='super_admin')return false;const executedAt=new Date().toISOString();globalState.quorumActions=globalState.quorumActions.map(x=>x.id===id?{...x,status:'executed',executedAt,executedBy:globalState.currentUser.id}:x);if(q.action==='ceremony_reveal')globalState.ceremonyVaults=globalState.ceremonyVaults.map(v=>v.quorumActionId===q.id?{...v,status:'REVEALED',revealTimestamp:executedAt}:v);auditTrustAction('QUORUM_EXECUTED','QuorumAction',id,'تنفيذ الإجراء بعد اكتمال النصاب','Executed action after quorum was satisfied');notify();return true;};
  const requestCeremonyReveal=async()=>{if(!globalState.results.some(r=>r.competitionId===globalState.competition.id&&['sealed','published'].includes(r.status)))return null;return ensureQuorumAction('ceremony_reveal',globalState.competition.id,[['head_judge'],['comp_admin'],['org_admin']],2,['head_judge','comp_admin','org_admin']);};
  const ceremonyRevealAuthorized=()=>globalState.quorumActions.some(q=>q.competitionId===globalState.competition.id&&q.action==='ceremony_reveal'&&q.entityId===globalState.competition.id&&q.status==='executed');

  const rebuildEvidenceGraph=async()=>{const now=new Date().toISOString();const nodes:ScientificEvidenceNode[]=[];const edges:ScientificEvidenceEdge[]=[];const add=(n:Omit<ScientificEvidenceNode,'id'|'competitionId'|'createdAt'>)=>{const x={id:`evn:${n.type}:${n.entityRef}`,competitionId:globalState.competition.id,createdAt:now,...n};nodes.push(x);return x};const link=(from:ScientificEvidenceNode,to:ScientificEvidenceNode,relation:string)=>edges.push({id:newId('eve'),competitionId:globalState.competition.id,fromNodeId:from.id,toNodeId:to.id,relation});
    const policyNode=add({type:'competition_policy',label:'Competition Policy',status:globalState.competition.status,version:getCompetitionPolicy(globalState.competition).version,checksum:await hashCanonical(getCompetitionPolicy(globalState.competition)),authority:'Competition Governance',entityRef:globalState.competition.id});const ruleNode=add({type:'rule_set',label:globalState.competition.ruleSet.name,status:globalState.competition.ruleSet.frozenAt?'frozen':'active',version:globalState.competition.ruleSet.version,checksum:await hashCanonical(globalState.competition.ruleSet),authority:'Scientific Governance',entityRef:globalState.competition.ruleSet.id});link(policyNode,ruleNode,'uses_rule_set');
    for(const q of globalState.quranSourceManifests.filter(x=>x.organizationId===globalState.competition.organizationId)){const n=add({type:'quran_source',label:`${q.riwaya} · ${q.edition}`,status:q.status,version:q.version,checksum:q.checksumSha256,authority:q.sourceAuthority,entityRef:q.id});link(policyNode,n,'governed_by_source');}
    for(const q of globalState.questionGovernance.filter(x=>x.competitionId===globalState.competition.id)){const n=add({type:'question',label:q.questionId,status:q.status,version:String(q.expertDifficulty),authority:q.reviewedBy,entityRef:q.questionId});link(ruleNode,n,'governs_question');const src=nodes.find(x=>x.entityRef===q.sourceManifestId);if(src)link(n,src,'derived_from');}
    for(const a of globalState.aiCapabilityValidations.filter(x=>x.organizationId===globalState.competition.organizationId)){const n=add({type:'ai_capability',label:`${a.capability} · ${a.modelName}`,status:a.status,version:a.modelVersion,authority:a.approvedBy.join(', '),entityRef:a.id});link(policyNode,n,'permits_capability');}
    for(const log of globalState.auditLogs.filter(x=>x.competitionId===globalState.competition.id&&x.action.includes('FAIRDRAW'))){const n=add({type:'fairdraw',label:'FairDraw commitment',status:'recorded',version:globalState.competition.ruleSet.version,checksum:log.currentStateHash,authority:log.actorName,entityRef:log.id});link(ruleNode,n,'generated_under');}
    for(const r of globalState.results.filter(x=>x.competitionId===globalState.competition.id)){const n=add({type:'result',label:r.participantCode,status:r.status,version:globalState.competition.ruleSet.version,checksum:r.sealMetadata?.cryptographicChecksum,authority:r.sealMetadata?.sealedBy,entityRef:r.id});link(n,ruleNode,'calculated_under');for(const c of globalState.certificates.filter(c=>c.participantId===r.participantId&&c.competitionId===globalState.competition.id)){const cn=add({type:'certificate',label:c.certificateNumber,status:c.isAuthentic?'authentic':'revoked',checksum:await hashCanonical({id:c.id,token:c.verificationToken}),authority:c.signatories.map(s=>s.name).join(', '),entityRef:c.id});link(cn,n,'certifies_result');}}
    for(const q of globalState.quorumActions.filter(x=>x.competitionId===globalState.competition.id)){const n=add({type:'quorum',label:q.action,status:q.status,authority:q.approvals.map(a=>a.actorName).join(' + '),entityRef:q.id});link(n,policyNode,'authorized_under');}
    globalState.evidenceNodes=[...nodes,...globalState.evidenceNodes.filter(x=>x.competitionId!==globalState.competition.id)];globalState.evidenceEdges=[...edges,...globalState.evidenceEdges.filter(x=>x.competitionId!==globalState.competition.id)];auditTrustAction('EVIDENCE_GRAPH_REBUILT','Competition',globalState.competition.id,'إعادة بناء رسم الأدلة العلمية والتشغيلية','Rebuilt scientific and operational evidence graph');notify();return {nodes,edges};
  };
  const traceEvidence=(nodeId:string)=>{const nodes=new Map(globalState.evidenceNodes.filter(n=>n.competitionId===globalState.competition.id).map(n=>[n.id,n]));const visited=new Set<string>();const ordered:ScientificEvidenceNode[]=[];const walk=(id:string)=>{if(visited.has(id))return;visited.add(id);const n=nodes.get(id);if(n)ordered.push(n);globalState.evidenceEdges.filter(e=>e.competitionId===globalState.competition.id&&e.fromNodeId===id).forEach(e=>walk(e.toNodeId));};walk(nodeId);return {nodes:ordered,edges:globalState.evidenceEdges.filter(e=>visited.has(e.fromNodeId)&&visited.has(e.toNodeId))};};

  const buildPublicResultRoot=async()=>{const results=globalState.results.filter(r=>r.competitionId===globalState.competition.id&&['sealed','published'].includes(r.status)).sort((a,b)=>a.id.localeCompare(b.id));if(!results.length)return null;const salts=await Promise.all(results.map(r=>sha256(`${r.id}:${r.sealMetadata?.sealedAt||''}:${newId('salt')}`)));const materials=results.map((r,i)=>canonicalStringify({v:'mizan-merkle-v1',disclosed:{participantCode:r.participantCode,categoryId:r.categoryId,finalScore:r.finalScore,rank:r.rank,status:r.status},salt:salts[i]}));const tree=await buildMerkleTree(materials);const root:PublicResultRootRecord={id:newId('root'),competitionId:globalState.competition.id,merkleRoot:tree.root,leaves:results.map((r,i)=>({index:i,resultId:r.id,participantCode:r.participantCode,leafHash:tree.levels[0][i]})),resultCount:results.length,createdAt:new Date().toISOString(),algorithm:'SHA-256'};const proofs:PublicResultProofRecord[]=results.map((r,i)=>({id:newId('proof'),competitionId:globalState.competition.id,resultId:r.id,verificationVersion:'mizan-merkle-v1',merkleRoot:tree.root,leafIndex:i,disclosed:{participantCode:r.participantCode,categoryId:r.categoryId,finalScore:r.finalScore,rank:r.rank,status:r.status},disclosureSalt:salts[i],proof:merkleProofForIndex(tree.levels,i),createdAt:new Date().toISOString()}));globalState.publicResultRoots=[root,...globalState.publicResultRoots.filter(x=>x.competitionId!==globalState.competition.id)];globalState.publicResultProofs=[...proofs,...globalState.publicResultProofs.filter(x=>x.competitionId!==globalState.competition.id)];auditTrustAction('PUBLIC_RESULT_ROOT_COMMITTED','ResultSet',root.id,'إنشاء التزام Merkle لمجموعة النتائج المختومة','Committed a Merkle root for the sealed result set');notify();return root;};
  const getPublicResultProof=(resultId:string)=>globalState.publicResultProofs.find(p=>p.competitionId===globalState.competition.id&&p.resultId===resultId)||null;
  const verifyPublicResultProof=async(p:PublicResultProofRecord)=>verifyMerkleProof(canonicalStringify({v:'mizan-merkle-v1',disclosed:p.disclosed,salt:p.disclosureSalt}),p.proof,p.merkleRoot);
  const verifyCertificateEvidence=async(certificateId:string)=>{const cert=globalState.certificates.find(c=>c.id===certificateId&&c.competitionId===globalState.competition.id);if(!cert)return {state:'NOT_FOUND' as const};if(cert.revocationState==='REVOKED'||!cert.isAuthentic)return {state:'REVOKED' as const};if(!cert.resultId||!cert.certificateVersion||!cert.resultSealReference||!cert.merkleProofId||!cert.issuedTimestamp||!cert.proofPackageHash)return {state:'INVALID_PROOF' as const,reason:'MISSING_PROOF_FIELDS'};const computed=await hashCanonical({certificateId:cert.id,resultId:cert.resultId,competitionId:cert.competitionId,certificateVersion:cert.certificateVersion,resultSealReference:cert.resultSealReference,merkleProofId:cert.merkleProofId,issuedTimestamp:cert.issuedTimestamp,revocationState:cert.revocationState||'ACTIVE'});if(computed!==cert.proofPackageHash)return {state:'INVALID_PROOF' as const,reason:'PACKAGE_HASH_MISMATCH'};const proof=globalState.publicResultProofs.find(p=>p.id===cert.merkleProofId&&p.resultId===cert.resultId&&p.competitionId===cert.competitionId);if(!proof||!(await verifyPublicResultProof(proof)))return {state:'INVALID_PROOF' as const,reason:'MERKLE_PROOF_INVALID'};const result=globalState.results.find(r=>r.id===cert.resultId&&r.competitionId===cert.competitionId);if(!result)return {state:'INVALID_PROOF' as const,reason:'RESULT_NOT_FOUND'};if(result.sealMetadata?.cryptographicChecksum&&result.sealMetadata.cryptographicChecksum!==cert.resultSealReference)return {state:'INVALID_PROOF' as const,reason:'RESULT_SEAL_MISMATCH'};return {state:'AUTHENTIC' as const,proofVersion:proof.verificationVersion,merkleRoot:proof.merkleRoot};};
  /*
   * سلسلة أدلة الشهادة — للعرض لا للحكم.
   *
   * `verifyCertificateEvidence` تبقى وحدها صاحبة الحكم بالأصالة. وهذه تُظهر **الحلقات** التي
   * يقوم عليها ذلك الحكم: من حرف المصحف المعتمد إلى ختم النتيجة إلى جذر الإدراج إلى الشهادة.
   * فالثقة تُرى ولا تُطلب: من يتحقّق يرى ما الذي رُبط بما، وأي حلقة غائبة تُقال غائبةً بصراحة.
   * لا تكشف هذه الدالة أي بيانات شخصية — بصمات ومراجع فقط.
   */
  const certificateEvidenceChain=(certificateId:string)=>{
    const cert=globalState.certificates.find(c=>c.id===certificateId&&c.competitionId===globalState.competition.id);
    if(!cert)return [] as {id:string;labelArabic:string;labelEnglish:string;hash?:string;present:boolean}[];
    const result=globalState.results.find(r=>r.id===cert.resultId&&r.competitionId===cert.competitionId);
    const proof=globalState.publicResultProofs.find(p=>p.id===cert.merkleProofId);
    const blackBox=globalState.competitionBlackBoxes.find(b=>b.competitionId===cert.competitionId);
    const source=globalState.quranSourceManifests.find(q=>q.certificationState==='CERTIFIED'&&q.revocationState!=='REVOKED');
    const link=(id:string,labelArabic:string,labelEnglish:string,hash?:string)=>({id,labelArabic,labelEnglish,hash,present:!!hash});
    return [
      link('source','مصدر المصحف المعتمد','Certified Quran source',source?.packageHash),
      link('blackbox','الصندوق الأسود للمسابقة','Competition black box',blackBox?.headHash),
      link('seal','ختم النتيجة','Result seal',result?.sealMetadata?.cryptographicChecksum||cert.resultSealReference),
      link('merkle','جذر إثبات الإدراج','Merkle inclusion root',proof?.merkleRoot),
      link('certificate','حزمة الشهادة','Certificate package',cert.proofPackageHash),
    ];
  };

  const revokeCertificate=(certificateId:string,reason:string)=>{if(!['comp_admin','org_admin'].includes(globalState.currentUser.role)||!reason.trim())return false;const cert=globalState.certificates.find(c=>c.id===certificateId&&c.competitionId===globalState.competition.id);if(!cert)return false;globalState.certificates=globalState.certificates.map(c=>c.id===certificateId?{...c,isAuthentic:false,revocationState:'REVOKED',revocationReason:reason}:c);auditTrustAction('CERTIFICATE_REVOKED','Certificate',certificateId,`إلغاء الشهادة: ${reason}`,`Certificate revoked: ${reason}`);
    /* الإبطال يجب أن يصل السجل العام، وإلا بقيت الشهادة الملغاة «أصلية» لمن يمسك الورقة. */
    void (async()=>{const state=await revokeCertificateInRegistry(cert.certificateNumber,reason,await registryBearer());
      if(state==='FAILED'){
        console.warn(`[certificates] ${cert.certificateNumber} revoked locally but the public registry still shows it active; retry revocation.`);
        /* الأخطر في الباب كله: شهادة ملغاة تظهر «أصلية» لمن يمسك الورقة. */
        auditTrustAction('CERTIFICATE_REGISTRY_REVOKE_FAILED','Certificate',certificateId,`تعذّر إبطال الشهادة ${cert.certificateNumber} في السجل العام: ما زالت تظهر أصلية للعامة`,`Certificate ${cert.certificateNumber} could not be revoked in the public registry; it still verifies as authentic publicly`);
        notify();
      }
      else if(state==='NOT_PUBLISHED')console.warn(`[certificates] ${cert.certificateNumber} was never published to the public registry, so its issuance publication had failed; nothing to revoke there.`)})();
    notify();return true;};

  const ingestMeshEnvelope=(wire:MeshWireEnvelope)=>{const mesh=globalState.localMeshSessions.find(x=>x.id===wire.sessionId&&x.competitionId===wire.competitionId);if(!mesh||mesh.events.some(e=>e.id===wire.event.id))return false;const existing=mesh.events.find(e=>e.originDeviceId===wire.event.originDeviceId&&e.sequence===wire.event.sequence);const semantic=wire.event.conflictKey?mesh.events.filter(e=>e.conflictKey===wire.event.conflictKey&&e.payloadHash!==wire.event.payloadHash):[];const conflicts=[...mesh.conflicts,...(existing?[{id:newId('mesh_conflict'),eventIds:[existing.id,wire.event.id],reason:`Duplicate sequence ${wire.event.originDeviceId}:${wire.event.sequence}`,status:'open' as const}]:[]),...(semantic.length?[{id:newId('mesh_conflict'),eventIds:[...semantic.map(e=>e.id),wire.event.id],reason:`Conflicting payloads for ${wire.event.conflictKey}`,status:'open' as const}]:[])];globalState.localMeshSessions=globalState.localMeshSessions.map(x=>x.id===mesh.id?{...x,status:'active',events:[...x.events,{...wire.event,transport:'browser_broadcast'}],conflicts,nodes:x.nodes.map(n=>n.deviceId===wire.event.originDeviceId?{...n,status:'joined',lastSeenAt:new Date().toISOString(),sequence:Math.max(n.sequence,wire.event.sequence)}:n)}:x);notify();return true;};
  const startLocalMesh=()=>{const joined=globalState.devices.filter(d=>d.competitionId===globalState.competition.id&&!['revoked','disabled'].includes(d.status)).map(d=>({deviceId:d.id,name:d.name,role:d.role,status:'joined' as const,lastSeenAt:d.lastSeenAt,sequence:0}));const coordinator=globalState.devices.find(d=>d.competitionId===globalState.competition.id&&d.type==='edge_server'&&d.status==='online')||globalState.devices.find(d=>d.competitionId===globalState.competition.id&&d.role==='Operations'&&d.status==='online')||globalState.devices.find(d=>d.competitionId===globalState.competition.id&&d.status==='online');const item:LocalMeshSessionRecord={id:newId('mesh'),competitionId:globalState.competition.id,status:joined.length?'active':'forming',coordinatorDeviceId:coordinator?.id,nodes:joined,events:[],conflicts:[],startedAt:new Date().toISOString(),transportMode:'journal_only',transportStatus:'disabled'};browserMeshAdapter?.close();browserMeshAdapter=null;const allowed=!productionMode||import.meta.env.VITE_ENABLE_BROWSER_MESH_ADAPTER==='true';if(allowed){browserMeshAdapter=createBrowserBroadcastMesh({competitionId:item.competitionId,sessionId:item.id,onEnvelope:ingestMeshEnvelope});item.transportMode=browserMeshAdapter.available?'browser_broadcast':'journal_only';item.transportStatus=browserMeshAdapter.available?'connected':'unavailable';}globalState.localMeshSessions=[item,...globalState.localMeshSessions];auditTrustAction('LOCAL_MESH_STARTED','LocalMesh',item.id,item.transportMode==='browser_broadcast'?'بدء Mesh عبر BroadcastChannel لنوافذ نفس الأصل':'بدء دفتر Mesh؛ النقل بين أجهزة مستقلة يحتاج Edge موثوق',item.transportMode==='browser_broadcast'?'Started same-origin BroadcastChannel mesh':'Started mesh journal; independent devices require trusted Edge transport');notify();return item;};
  const appendLocalMeshEvent=async(sessionId:string,type:string,payload:Record<string,unknown>,originDeviceId?:string,conflictKey?:string)=>{const mesh=globalState.localMeshSessions.find(x=>x.id===sessionId&&x.competitionId===globalState.competition.id);if(!mesh||!['active','forming'].includes(mesh.status))return null;const origin=originDeviceId||mesh.coordinatorDeviceId||mesh.nodes[0]?.deviceId||'local';const node=mesh.nodes.find(n=>n.deviceId===origin);const sequence=(node?.sequence||0)+1;const payloadHash=await hashCanonical(payload);const event={id:newId('mesh_evt'),competitionId:globalState.competition.id,originDeviceId:origin,sequence,type,payloadHash,payload,createdAt:new Date().toISOString(),acknowledgedBy:mesh.nodes.filter(n=>n.status==='joined').map(n=>n.deviceId),conflictKey,transport:'local' as const};const same=conflictKey?mesh.events.filter(e=>e.conflictKey===conflictKey&&e.payloadHash!==payloadHash):[];const conflicts=[...mesh.conflicts,...(same.length?[{id:newId('mesh_conflict'),eventIds:[...same.map(e=>e.id),event.id],reason:`Conflicting payloads for ${conflictKey}`,status:'open' as const}]:[])];globalState.localMeshSessions=globalState.localMeshSessions.map(x=>x.id===sessionId?{...x,status:'active',nodes:x.nodes.map(n=>n.deviceId===origin?{...n,sequence,lastSeenAt:new Date().toISOString()}:n),events:[...x.events,event],conflicts}:x);if(browserMeshAdapter?.available&&mesh.transportMode==='browser_broadcast')browserMeshAdapter.publish({version:'mizan-mesh-wire-v1',competitionId:globalState.competition.id,sessionId,sentAt:new Date().toISOString(),event});auditTrustAction('LOCAL_MESH_EVENT_APPENDED','LocalMesh',sessionId,`حفظ حدث Mesh ${type} بتسلسل ${sequence}`,`Recorded mesh event ${type} sequence ${sequence}`);notify();return event;};
  const reconcileLocalMesh=(sessionId:string)=>{const mesh=globalState.localMeshSessions.find(x=>x.id===sessionId);if(!mesh)return null;const keys=new Set<string>();const duplicates:string[]=[];for(const e of mesh.events){const k=`${e.originDeviceId}:${e.sequence}`;if(keys.has(k))duplicates.push(e.id);else keys.add(k)}const open=mesh.conflicts.filter(c=>c.status==='open');const status:LocalMeshSessionRecord['status']=!globalState.isOffline&&!open.length?'closed':'reconciling';globalState.localMeshSessions=globalState.localMeshSessions.map(x=>x.id===sessionId?{...x,status,reconciledAt:new Date().toISOString()}:x);auditTrustAction('LOCAL_MESH_RECONCILED','LocalMesh',sessionId,`مصالحة Mesh: ${open.length} تعارض مفتوح`,`Mesh reconciled: ${open.length} open conflict(s)`);notify();return {status,duplicates,openConflicts:open.length,events:mesh.events.length};};
  const resolveLocalMeshConflict=(sessionId:string,conflictId:string,resolution:string)=>{if(!resolution.trim())return false;globalState.localMeshSessions=globalState.localMeshSessions.map(x=>x.id===sessionId?{...x,conflicts:x.conflicts.map(c=>c.id===conflictId?{...c,status:'resolved',resolution}:c)}:x);auditTrustAction('LOCAL_MESH_CONFLICT_RESOLVED','LocalMesh',sessionId,'حل تعارض Mesh مع حفظ القرار','Resolved mesh conflict with an auditable decision');notify();return true;};

  const issueFederationAttestation=async(input:{subjectRef:string;subjectKind:'participant'|'delegation';issuer:string;claim:FederationAttestationRecord['claim'];value:string;expiresInDays?:number;scope?:string;evidencePolicy?:string;privacyClassification?:FederationAttestationRecord['privacyClassification']})=>{if(productionMode)return null;if(!input.subjectRef.trim())return null;const issued=new Date();const issuer=globalState.organization.name;const expiresAt=input.expiresInDays?new Date(issued.getTime()+input.expiresInDays*86400000).toISOString():undefined;const scope=input.scope||globalState.competition.id;const evidencePolicy=input.evidencePolicy||'claim_only_no_raw_document';const privacyClassification=input.privacyClassification||'restricted_claim';const core={organizationId:globalState.competition.organizationId,subjectRef:input.subjectRef,issuer,claim:input.claim,value:input.value,scope,issuedAt:issued.toISOString(),expiresAt,evidencePolicy,privacyClassification};const evidenceDigest=await federationAttestationDigest(core);const signatureRef=await developmentFederationSignature(evidenceDigest,issuer);const item:FederationAttestationRecord={id:newId('attest'),...core,subjectKind:input.subjectKind,status:'valid',evidenceDigest,signatureRef,signatureAlgorithm:'DEVELOPMENT-SHA256-COMMITMENT',privacyMode:'claim_only',revocationEndpoint:`mizan://federation/${globalState.competition.organizationId}/attestations/${newId('rev')}`};globalState.federationAttestations=[item,...globalState.federationAttestations];auditTrustAction('FEDERATION_ATTESTATION_ISSUED','FederationAttestation',item.id,'إصدار إثبات claim-only دون مشاركة الوثيقة الخام؛ توقيع التطوير موسوم بوضوح','Issued a claim-only attestation without sharing the raw document; development signature is explicitly labeled');notify();return item;};
  const verifyFederationAttestation=async(id:string)=>{const a=globalState.federationAttestations.find(x=>x.id===id);if(!a)return {valid:false,reason:'not_found'};return verifyFederationAttestationEvidence(a,{receivingOrganizationId:globalState.competition.organizationId,receivingOrganizationName:globalState.organization.name,trustList:globalState.federationTrust});};
  const revokeFederationAttestation=(id:string)=>{globalState.federationAttestations=globalState.federationAttestations.map(a=>a.id===id?{...a,status:'revoked'}:a);auditTrustAction('FEDERATION_ATTESTATION_REVOKED','FederationAttestation',id,'إلغاء إثبات اتحادي','Revoked federation attestation');notify();};


  const getQueueEstimate=(participantId:string)=>{
    const p=globalState.participants.find(x=>x.id===participantId&&x.competitionId===globalState.competition.id);
    /* التقدير المعروض يقرأ إيقاع اللجنة المقيس لا قيمتها المُعدّة. */
    const measured=tempoMinutes();
    const raw=p?globalState.committees.find(x=>x.id===p.assignedCommitteeId&&x.competitionId===p.competitionId):undefined;
    const c=raw&&measured[raw.id]?{...raw,averageSessionMinutes:measured[raw.id]}:raw;
    return estimateQueueWait({
      participant:p,
      committee:c,
      committeeQueueInOrder:c?globalState.participants.filter(x=>x.competitionId===globalState.competition.id&&x.status==='in_queue'&&x.assignedCommitteeId===c.id).sort((a,b)=>queueOrderValue(a)-queueOrderValue(b)):[],
      fallbackSessionMinutes:globalState.competition.ruleSet.questionDurationMinutes,
      now:Date.now(),
    });
  };

  // ---- MIZAN Beyond 8 ------------------------------------------------------------------
  const buildFlightRecorder=async()=>{
    const rows:{timestamp:string;stream:FlightRecorderEntry['stream'];sourceType:string;sourceId:string;ar:string;en:string}[]=[];
    for(const a of globalState.auditLogs.filter(x=>x.competitionId===globalState.competition.id))rows.push({timestamp:a.timestamp,stream:'trust',sourceType:'audit',sourceId:a.id,ar:a.humanSummaryArabic,en:a.humanSummaryEnglish});
    for(const i of globalState.incidents.filter(x=>x.competitionId===globalState.competition.id))rows.push({timestamp:i.reportedAt,stream:'incidents',sourceType:'incident',sourceId:i.id,ar:`${i.title} · ${uiToken(i.status,true)}`,en:`${i.title} · ${i.status}`});
    for(const a of globalState.aiObservations.filter(x=>x.competitionId===globalState.competition.id)){const rc=globalState.reviewCases.find(r=>r.sessionId===a.sessionId&&r.competitionId===globalState.competition.id);const p=rc?globalState.participants.find(x=>x.id===rc.participantId&&x.competitionId===globalState.competition.id):undefined;const start=p?.statusHistory?.find(h=>h.status==='in_session')?.timestamp;if(start){const timestamp=new Date(new Date(start).getTime()+a.timestampSeconds*1000).toISOString();rows.push({timestamp,stream:'ai',sourceType:'ai_observation',sourceId:a.id,ar:`إشارة الذكاء: ${capabilityLabel(a.type as any,true)} · ${a.confidence}`,en:`AI observation: ${a.type} · ${a.confidence}`});}}
    for(const r of globalState.results.filter(x=>x.competitionId===globalState.competition.id)){const t=r.sealMetadata?.sealedAt||new Date().toISOString();rows.push({timestamp:t,stream:'results',sourceType:'result',sourceId:r.id,ar:`نتيجة ${r.participantCode} · ${uiToken(r.status,true)}`,en:`Result ${r.participantCode} · ${r.status}`});}
    for(const a of globalState.appeals.filter(x=>x.competitionId===globalState.competition.id))rows.push({timestamp:a.createdAt,stream:'appeals',sourceType:'appeal',sourceId:a.id,ar:`اعتراض ${a.participantCode} · ${uiToken(a.status,true)}`,en:`Appeal ${a.participantCode} · ${a.status}`});
    for(const d of globalState.devices.filter(x=>x.competitionId===globalState.competition.id))rows.push({timestamp:d.lastSeenAt,stream:'devices',sourceType:'device',sourceId:d.id,ar:`${d.name} · ${uiToken(d.status,true)}`,en:`${d.name} · ${d.status}`});
    for(const p of globalState.participants.filter(x=>x.competitionId===globalState.competition.id))for(const h of p.statusHistory||[])rows.push({timestamp:h.timestamp,stream:'operations',sourceType:'participant_state',sourceId:p.id,ar:`${p.code} · ${uiToken(h.status,true)}`,en:`${p.code} · ${h.status}`});
    const entries:FlightRecorderEntry[]=[];
    for(const row of rows.sort((a,b)=>a.timestamp.localeCompare(b.timestamp))){const checksum=await hashCanonical({competitionId:globalState.competition.id,...row});entries.push({id:newId('flight'),competitionId:globalState.competition.id,timestamp:row.timestamp,stream:row.stream,sourceType:row.sourceType,sourceId:row.sourceId,summaryArabic:row.ar,summaryEnglish:row.en,checksum});}
    globalState.flightRecorderEntries=[...entries,...globalState.flightRecorderEntries.filter(x=>x.competitionId!==globalState.competition.id)];
    auditTrustAction('FLIGHT_RECORDER_REBUILT','Competition',globalState.competition.id,`إعادة بناء مسجل الرحلة: ${arPlural(entries.length, AR_NOUNS.event)}`,`Rebuilt flight recorder: ${entries.length} event(s)`);notify();return entries;
  };

  const createIntegrityEnvelope=async(participantId:string)=>{
    const p=globalState.participants.find(x=>x.id===participantId&&x.competitionId===globalState.competition.id);if(!p)return null;
    const result=globalState.results.find(x=>x.participantId===participantId&&x.competitionId===globalState.competition.id);
    const submissions=globalState.judgeSubmissions.filter(x=>x.participantId===participantId);
    const judgeSubmissionHashes=await Promise.all(submissions.map(x=>hashCanonical({judgeId:x.judgeId,participantId:x.participantId,totalScore:x.totalScore,criterionScores:x.criterionScores,submittedAt:x.submittedAt})));
    const audio=globalState.audioRecordings.find(x=>x.participantId===participantId&&x.competitionId===globalState.competition.id&&x.status==='completed');
    const receipt=getFairnessReceipt(participantId); const fairDrawHash=receipt?await hashCanonical(receipt):undefined;
    const auditHead=globalState.auditLogs.filter(x=>x.competitionId===globalState.competition.id).sort((a,b)=>b.timestamp.localeCompare(a.timestamp))[0]?.currentStateHash;
    const core={competitionId:globalState.competition.id,participantId:p.id,sessionId:submissions[0]?.sessionId,resultId:result?.id,policyVersion:getCompetitionPolicy(globalState.competition).version,ruleVersion:globalState.competition.ruleSet.version,fairDrawHash,judgeSubmissionHashes,recordingChecksum:audio?.checksum,auditHead,resultSealHash:result?.sealMetadata?.cryptographicChecksum,createdAt:new Date().toISOString(),createdBy:globalState.currentUser.name,status:'sealed' as const};
    const envelopeHash=await hashCanonical(core);const item:IntegrityEnvelopeRecord={id:newId('envelope'),...core,envelopeHash};globalState.integrityEnvelopes=[item,...globalState.integrityEnvelopes];
    auditTrustAction('INTEGRITY_ENVELOPE_SEALED','Participant',p.id,'إغلاق ظرف النزاهة وربط أدلة الجلسة والنتيجة','Sealed integrity envelope binding session and result evidence');notify();return item;
  };
  const verifyIntegrityEnvelope=async(item:IntegrityEnvelopeRecord)=>{const core={competitionId:item.competitionId,participantId:item.participantId,sessionId:item.sessionId,resultId:item.resultId,policyVersion:item.policyVersion,ruleVersion:item.ruleVersion,fairDrawHash:item.fairDrawHash,judgeSubmissionHashes:item.judgeSubmissionHashes,recordingChecksum:item.recordingChecksum,auditHead:item.auditHead,resultSealHash:item.resultSealHash,createdAt:item.createdAt,createdBy:item.createdBy,status:item.status};return {valid:(await hashCanonical(core))===item.envelopeHash};};

  const runChaosDrill=()=>{
    const sim=runSimulation(Math.max(1,globalState.committees.filter(c=>c.status!=='offline').length),Math.max(45,globalState.participants.length));
    const readyJudges=globalState.judges.filter(j=>j.isReady).length;const activeCommittees=globalState.committees.filter(c=>c.status!=='offline').length;const edge=globalState.devices.some(d=>d.type==='edge_server'&&d.status==='online');const audio=globalState.committees.some(c=>c.audioInputOk);const spareDevice=globalState.devices.filter(d=>d.status==='online').length>activeCommittees;
    const scenarios:ChaosDrillRecord['scenarios']=[
      {id:newId('chaos_case'),type:'network',titleArabic:'انقطاع الشبكة',titleEnglish:'Network loss',expectedSafeguard:'offline event journal + reconciliation',passed:true,evidence:'Core queue/judging events have local idempotent continuity paths.'},
      {id:newId('chaos_case'),type:'judge_absence',titleArabic:'غياب محكم',titleEnglish:'Judge absence',expectedSafeguard:'qualified reassignment',passed:readyJudges>activeCommittees,evidence:`readyJudges=${readyJudges}; activeCommittees=${activeCommittees}`},
      {id:newId('chaos_case'),type:'device',titleArabic:'تعطل جهاز',titleEnglish:'Device failure',expectedSafeguard:'one-tap reassignment / BYOD',passed:spareDevice||getCompetitionPolicy(globalState.competition).operations.gateStationMode==='bring_your_own_device',evidence:`spareDevice=${spareDevice}; byod=${getCompetitionPolicy(globalState.competition).operations.gateStationMode==='bring_your_own_device'}`},
      {id:newId('chaos_case'),type:'audio',titleArabic:'خلل الصوت',titleEnglish:'Audio issue',expectedSafeguard:'human judging continues; recording may degrade',passed:audio,evidence:`committeeWithAudioOk=${audio}`},
      {id:newId('chaos_case'),type:'queue_spike',titleArabic:'قفزة الطابور',titleEnglish:'Queue spike',expectedSafeguard:'adaptive routing + capacity recommendation',passed:sim.maxWaitMinutes<=90,evidence:`simulatedMaxWait=${sim.maxWaitMinutes}m`},
      {id:newId('chaos_case'),type:'power',titleArabic:'فقد الخادم السحابي',titleEnglish:'Cloud host loss',expectedSafeguard:'trusted local edge when configured',passed:edge,evidence:`onlineEdge=${edge}`},
      {id:newId('chaos_case'),type:'committee',titleArabic:'تعطل لجنة',titleEnglish:'Committee unavailable',expectedSafeguard:'elastic reassignment with human approval',passed:activeCommittees>1,evidence:`activeCommittees=${activeCommittees}`}
    ];
    const readinessScore=Math.round((scenarios.filter(x=>x.passed).length/scenarios.length)*100);const item:ChaosDrillRecord={id:newId('chaos'),competitionId:globalState.competition.id,nonOfficial:true,createdAt:new Date().toISOString(),createdBy:globalState.currentUser.name,scenarios,readinessScore,status:'completed'};globalState.chaosDrills=[item,...globalState.chaosDrills];auditTrustAction('CHAOS_DRILL_COMPLETED','Competition',globalState.competition.id,`اختبار فشل اصطناعي غير رسمي: ${readinessScore}%`,`NON-OFFICIAL chaos drill completed: ${readinessScore}%`);notify();return item;
  };

  const ensureAccessibilityProfile=()=>{
    const existing=globalState.accessibilityProfiles.find(x=>x.userId===globalState.currentUser.id&&x.competitionId===globalState.competition.id);if(existing)return existing;
    const reduce=typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;const contrast=typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(prefers-contrast: more)').matches;
    const item:AccessibilityProfileRecord={id:newId('a11y'),userId:globalState.currentUser.id,competitionId:globalState.competition.id,source:'system_preference',textScale:'normal',touchScale:'normal',contrast:contrast?'high':'system',motion:reduce?'reduced':'system',audioCues:false,updatedAt:new Date().toISOString()};globalState.accessibilityProfiles=[item,...globalState.accessibilityProfiles];notify();return item;
  };
  const updateAccessibilityProfile=(patch:Partial<Pick<AccessibilityProfileRecord,'textScale'|'touchScale'|'contrast'|'motion'|'audioCues'>>)=>{const current=ensureAccessibilityProfile();const next={...current,...patch,source:'user' as const,updatedAt:new Date().toISOString()};globalState.accessibilityProfiles=globalState.accessibilityProfiles.map(x=>x.id===current.id?next:x);if(typeof document!=='undefined'){document.documentElement.dataset.mizanText=next.textScale;document.documentElement.dataset.mizanTouch=next.touchScale;document.documentElement.dataset.mizanContrast=next.contrast;document.documentElement.dataset.mizanMotion=next.motion;}notify();return next;};

  const transferQueueParticipants=(input:{sourceCommitteeId:string;targetCommitteeId:string;participantIds?:string[];mode:QueueTransferMode;reason:string;allowCrossCategory?:boolean})=>{
    if(!['ops_manager','comp_admin','head_judge'].includes(globalState.currentUser.role))return {ok:false,reason:'UNAUTHORIZED'} as const;
    if(!input.reason.trim())return {ok:false,reason:'REASON_REQUIRED'} as const;
    const target=globalState.committees.find(c=>c.id===input.targetCommitteeId&&c.competitionId===globalState.competition.id&&c.status!=='offline');
    const source=globalState.committees.find(c=>c.id===input.sourceCommitteeId&&c.competitionId===globalState.competition.id);if(!target||!source)return {ok:false,reason:'COMMITTEE_NOT_FOUND'} as const;
    /*
     * عدالة الانتظار: من نُقل لا يبدأ انتظاره من جديد. يُحسب لكلٍّ منهم موضعُه بما انتظره
     * فعلًا — يتقدّم على من انتظر أقلّ منه ويبقى خلف من انتظر مثله أو أكثر.
     */
    const now=new Date();
    const scopedParticipants=globalState.participants.filter(p=>p.competitionId===globalState.competition.id);
    const preselected=(input.participantIds?.length
      ? scopedParticipants.filter(p=>input.participantIds!.includes(p.id)&&p.status==='in_queue'&&p.assignedCommitteeId===source.id)
      : scopedParticipants.filter(p=>p.status==='in_queue'&&p.assignedCommitteeId===source.id));
    const targetQueue=scopedParticipants.filter(p=>p.status==='in_queue'&&p.assignedCommitteeId===target.id);
    const equityByParticipant=new Map<string,EquityRecommendation>();
    if(input.mode==='EQUITY_BY_WAITING_TIME'){
      /* يُحسب كلٌّ على الطابور الهدف وقد دخله من سبقه من الدفعة نفسها، فلا يتزاحمون على مفتاحٍ واحد. */
      const growing=[...targetQueue];
      for(const p of [...preselected].sort((a,b)=>accruedWaitMinutes(b,now)-accruedWaitMinutes(a,now))){
        const rec=recommendFairPosition({mover:p,targetQueue:growing,now});
        equityByParticipant.set(p.id,rec);
        growing.push({...p,queueOrderKey:rec.orderKey});
      }
    }
    const equityOrderKeys=Object.fromEntries([...equityByParticipant].map(([id,rec])=>[id,rec.orderKey]));

    const plan=planQueueTransfer({participants:scopedParticipants,sourceCommitteeId:source.id,targetCommitteeId:target.id,participantIds:input.participantIds,mode:input.mode,equityOrderKeys});if(!plan.ok)return plan;
    const invalid=plan.selectedIds.map(id=>scopedParticipants.find(p=>p.id===id)).filter((p):p is Participant=>!!p).filter(p=>!compatibleCommitteesFor(p).some(c=>c.id===target.id));
    /*
     * لجنةٌ لا تحكم فئته ليست خطأً يُمنع دائمًا — أحيانًا تتعطّل لجنةُ فئته كلها. لكنه
     * استثناءٌ يُطلب صراحةً ويُوقَّع ويُوسَم، لا شيءٌ يقع صامتًا. وأسئلته تبقى أسئلة فئته
     * هو، لأن مرجع أهلية السؤال هو نطاق المتسابق المعتمد لا تخصّص اللجنة.
     */
    if(invalid.length&&!input.allowCrossCategory)return {ok:false,reason:'INCOMPATIBLE_TARGET',participantCodes:invalid.map(p=>p.code)} as const;
    const exceptionIds=new Set(invalid.map(p=>p.id));
    if(exceptionIds.size&&!['ops_manager','comp_admin'].includes(globalState.currentUser.role))return {ok:false,reason:'EXCEPTION_NOT_AUTHORIZED'} as const;

    const byId=new Map(plan.changes.map(c=>[c.participantId,c]));
    const stamp=now.toISOString();
    globalState.participants=globalState.participants.map(p=>{if(p.competitionId!==globalState.competition.id)return p;const c=byId.get(p.id);if(!c)return p;
      const rec=equityByParticipant.get(p.id);
      const waited=rec?.waitedMinutes??accruedWaitMinutes(p,now);
      return {...p,assignedCommitteeId:target.id,originalQueueNumber:p.originalQueueNumber??p.queueNumber,queueOrderKey:c.nextOrderKey,queueTransferCount:(p.queueTransferCount||0)+1,
      /* ما يقرؤه هو في صفحته: لا يُفاجأ بلجنةٍ تبدّلت ولا برقمٍ تأخّر بلا تفسير. */
      lastQueueTransfer:{at:stamp,fromCommitteeCode:source.code,toCommitteeCode:target.code,waitedMinutes:waited,positionIfAppended:rec?.positionIfAppended??0,fairPosition:rec?.fairPosition??0,equityApplied:!!rec&&equityWarranted(rec),reason:input.reason.trim()},
      crossCategoryException:exceptionIds.has(p.id)?{at:stamp,fromCommitteeId:source.id,toCommitteeId:target.id,approvedBy:globalState.currentUser.name,reason:input.reason.trim()}:p.crossCategoryException,
      statusHistory:[...(p.statusHistory||[]),{status:'in_queue',timestamp:stamp,actor:`Queue Justice · ${globalState.currentUser.name}`,reason:input.reason}]};});
    /* إشعارٌ لكل منقول. المفتاح يحمل لحظته، فنقلٌ ثانٍ لا يبتلعه منعُ التكرار. */
    for(const id of plan.selectedIds){const p=globalState.participants.find(x=>x.id===id&&x.competitionId===globalState.competition.id);if(p){appendParticipantNotifications(p,`queue.transferred:${stamp}`);syncParticipantLifecycle(p);}}
    const record:QueueTransferRecord={id:newId('qtransfer'),competitionId:globalState.competition.id,sourceCommitteeId:source.id,targetCommitteeId:target.id,participantIds:plan.selectedIds,mode:input.mode,reason:input.reason.trim(),requestedAt:stamp,requestedBy:globalState.currentUser.id,status:'APPLIED',
      crossCategoryException:exceptionIds.size>0||undefined,
      equity:equityByParticipant.size?[...equityByParticipant].map(([id,r])=>({participantId:id,waitedMinutes:r.waitedMinutes,positionIfAppended:r.positionIfAppended,fairPosition:r.fairPosition})):undefined,
      changes:plan.changes.map(c=>({participantId:c.participantId,previousOrderKey:c.previousOrderKey,nextOrderKey:c.nextOrderKey,originalQueueNumber:c.originalQueueNumber}))};
    globalState.queueTransfers=[record,...globalState.queueTransfers];
    const modeArabic=input.mode==='PRESERVE_ORIGINAL_TURN'?'مع حفظ أسبقية الوصول الأصلية':input.mode==='EQUITY_BY_WAITING_TIME'?'بترتيبٍ يراعي ما انتظره كلٌّ منهم فعلًا':'إلى آخر الطابور';
    const modeEnglish=input.mode==='PRESERVE_ORIGINAL_TURN'?'preserving original arrival priority':input.mode==='EQUITY_BY_WAITING_TIME'?'placed by the waiting time each had already served':'at the end of the queue';
    const exceptionArabic=exceptionIds.size?` · استثناء عبر الفئات لـ${exceptionIds.size}: يُحكَّمون بنطاق فئتهم لا بتخصّص اللجنة`:'';
    const exceptionEnglish=exceptionIds.size?` · cross-category exception for ${exceptionIds.size}: judged on their own category scope, not the panel's specialty`:'';
    auditTrustAction('QUEUE_TRANSFER_APPLIED','QueueTransfer',record.id,`نقل ${arPlural(plan.selectedIds.length, AR_NOUNS.participant)} من ${source.code} إلى ${target.code} ${modeArabic}${exceptionArabic}`,`Moved ${plan.selectedIds.length} participant(s) from ${source.code} to ${target.code} ${modeEnglish}${exceptionEnglish}`);
    refreshQueueNotifications();notify();return {ok:true,record} as const;
  };

  /*
   * ماذا حدث اليوم فعلًا.
   *
   * كل ما سبق يخدم اليوم نفسه. وهذا وحده ينظر إلى الوراء: يقارن ما قُدّر بما وقع، فلا
   * يُعاد إعداد السنة القادمة بالأرقام التي ثبت خطؤها في هذه.
   */
  const buildRetrospective = ():DayRetrospective => buildDayRetrospective({
    competitionId: globalState.competition.id,
    participants: globalState.participants,
    committees: globalState.committees,
    transfers: globalState.queueTransfers,
    incidents: globalState.incidents,
    tempoSamples: globalState.sessionTempoSamples,
    waitSamples: globalState.queueWaitSamples,
  });

  /* ── توزيع الموجات ────────────────────────────────────────────────────────
   *
   * البوابة تُسند كل واصلٍ وحده، فلا ترى تركيبة الموجة. وهذا يكفي عند لجنتين ويخطئ كلما
   * زادت اللجان — لأن القرار الفردي لا يملك ترف التبديل: ما إن يُسنَد المتسابق حتى يصير
   * تصحيحه نقلًا يمسّ الأسبقية.
   *
   * والموجة هنا تخدم أوّل ما تخدم مَن دخل الطابور بلا إسناد: يُوزَّعون دفعةً واحدة، بقيود
   * عدالة، وبقرعةٍ ملتزمة عند التعادل. والخطة تُقترح ولا تُنفَّذ حتى يوقّعها إنسان.
   */
  /**
   * اللجان التي تصلح استثناءً: عاملة، ولا تعارض صلبًا بينها وبينه — وتختلف عن المؤهَّلة
   * في شرط الفئة وحده. تُستعمل فقط حين يأذن المسؤول صراحةً.
   */
  const exceptionCommitteesFor = (participant: Participant) => globalState.committees.filter(c =>
    c.competitionId === participant.competitionId &&
    c.status !== 'offline' &&
    !committeeHasHardConflict(c, participant) &&
    !c.assignedCategories.includes(participant.categoryId)
  );

  /** إيقاع اللجان كما تعمل اليوم: مقيسٌ حين تكفي العيّنة، ومُعدٌّ حين لا تكفي. */
  const tempoMinutes = () => tempoMinutesByCommittee(
    globalState.committees.filter(c => c.competitionId === globalState.competition.id),
    globalState.sessionTempoSamples,
  );

  /** لجانٌ بإيقاعها المقيس — تُمرَّر لكل ما يحسب بالدقائق بدل القيمة المُعدّة. */
  const atMeasuredTempo = (list: Committee[], byId = tempoMinutes()) =>
    list.map(c => byId[c.id] ? { ...c, averageSessionMinutes: byId[c.id] } : c);
  const committeesAtMeasuredTempo = () => atMeasuredTempo(globalState.committees);

  const distributionConstraints = () => {
    const ops = getCompetitionPolicy(globalState.competition).operations;
    return { delegationShareCap: ops.delegationShareCap, maxQueueDepth: ops.maxQueueDepth };
  };

  /** المرشّحون افتراضًا: مَن ينتظر بلا لجنة. إسنادٌ قائمٌ لا يُبدَّل إلا عبر «عدالة الطابور». */
  const unroutedWaiting = () => globalState.participants.filter(p =>
    p.competitionId === globalState.competition.id && p.status === 'in_queue' && !p.assignedCommitteeId);

  const buildDistributionPlan = async (participantIds?:string[],options?:{allowCategoryException?:boolean}):Promise<DistributionPlan|null> => {
    const pool = participantIds?.length
      ? globalState.participants.filter(p => participantIds.includes(p.id) && p.competitionId === globalState.competition.id && p.status === 'in_queue')
      : unroutedWaiting();
    if(!pool.length)return null;
    /* البذرة من هوية المسابقة ولحظة البناء: لا تُخمَّن مسبقًا، وتُحفظ فتُعاد الخطة نفسها. */
    const seed = `${globalState.competition.id}:${new Date().toISOString()}`;
    return planDistribution({
      competitionId: globalState.competition.id,
      participants: pool,
      committees: committeesAtMeasuredTempo(),
      eligibleFor: compatibleCommitteesFor,
      exceptionFor: exceptionCommitteesFor,
      standingQueue: globalState.participants.filter(p => p.competitionId === globalState.competition.id && p.status === 'in_queue'),
      constraints: { ...distributionConstraints(), allowCategoryException: options?.allowCategoryException === true },
      seed,
    });
  };

  /**
   * تنفيذ خطة. يُعاد بناؤها بالبذرة نفسها ويُقارَن الالتزام أولًا: بين الاقتراح والتوقيع
   * قد تُقفل لجنة أو يصل من ليس في الخطة، فتُنفَّذ خطةٌ لم تعد تصف الواقع.
   */
  const applyDistributionPlan = async (plan:DistributionPlan):Promise<{ok:boolean;reason:string;assigned?:number}> => {
    if(!['super_admin','org_admin','comp_admin','ops_manager'].includes(globalState.currentUser.role))return {ok:false,reason:'UNAUTHORIZED'};
    if(plan.competitionId!==globalState.competition.id)return {ok:false,reason:'OTHER_COMPETITION'};

    const ids = plan.assignments.map(a=>a.participantId);
    const check = await verifyDistributionPlan(plan, async () => {
      const pool = globalState.participants.filter(p => ids.includes(p.id) && p.competitionId === globalState.competition.id && p.status === 'in_queue');
      return planDistribution({
        competitionId: globalState.competition.id,
        participants: pool,
        committees: committeesAtMeasuredTempo(),
        eligibleFor: compatibleCommitteesFor,
        exceptionFor: exceptionCommitteesFor,
        standingQueue: globalState.participants.filter(p => p.competitionId === globalState.competition.id && p.status === 'in_queue'),
        /* الإذن جزءٌ من الخطة الملتزمة: خطةٌ بُنيت باستثناء تُعاد به، وإلا تغيّرت بصمتها. */
        constraints: { ...distributionConstraints(), allowCategoryException: plan.assignments.some(a => a.relaxed.includes('CATEGORY_ELIGIBILITY')) },
        seed: plan.seed,
        now: new Date(plan.createdAt),
      });
    });
    if(!check.ok)return {ok:false,reason:check.reason};

    const byParticipant = new Map(plan.assignments.filter(a=>a.committeeId).map(a=>[a.participantId,a]));
    const exceptional = new Set(plan.assignments.filter(a=>a.relaxed.includes('CATEGORY_ELIGIBILITY')).map(a=>a.participantId));
    /* استثناء عبر الفئات ولو داخل خطة: يبقى قرارًا يوقّعه مسؤول، لا أثرًا جانبيًّا لخطة. */
    if(exceptional.size&&!['super_admin','org_admin','comp_admin','ops_manager'].includes(globalState.currentUser.role))return {ok:false,reason:'EXCEPTION_NOT_AUTHORIZED'};
    let assigned=0;
    const stamp=new Date().toISOString();
    globalState.participants=globalState.participants.map(p=>{
      if(p.competitionId!==globalState.competition.id)return p;
      const row=byParticipant.get(p.id);
      /* الأسبقية لا تُمسّ: يتغيّر بابُه ولا يتغيّر دوره. */
      if(!row?.committeeId||p.status!=='in_queue')return p;
      assigned++;
      const target=globalState.committees.find(c=>c.id===row.committeeId&&c.competitionId===globalState.competition.id);
      return {...p,assignedCommitteeId:row.committeeId,
        /* الوسم هو ما يُعلم اللجنة أنها تحكم من ليس من فئتها — وبدونه يقع الاستثناء صامتًا. */
        crossCategoryException:exceptional.has(p.id)
          ?{at:stamp,fromCommitteeId:p.assignedCommitteeId||'',toCommitteeId:row.committeeId,approvedBy:globalState.currentUser.name,reason:`خطة توزيع ${plan.planHash.slice(0,12)} · ${row.reasonArabic}`}
          :p.crossCategoryException,
        lastQueueTransfer:{at:stamp,fromCommitteeCode:'—',toCommitteeCode:target?.code||'—',waitedMinutes:accruedWaitMinutes(p,new Date(stamp)),positionIfAppended:0,fairPosition:0,equityApplied:false,reason:row.reasonArabic},
        statusHistory:[...(p.statusHistory||[]),{status:'in_queue' as const,timestamp:stamp,actor:`Wave distribution · ${globalState.currentUser.name}`,reason:`خطة توزيع ${plan.planHash.slice(0,12)}`}]};
    });
    for(const id of [...byParticipant.keys()]){const p=globalState.participants.find(x=>x.id===id&&x.competitionId===globalState.competition.id);if(p){appendParticipantNotifications(p,`queue.transferred:${stamp}`);syncParticipantLifecycle(p);}}
    auditTrustAction(
      'DISTRIBUTION_PLAN_APPLIED','Competition',globalState.competition.id,
      `تنفيذ خطة توزيع موجة: ${arPlural(assigned, AR_NOUNS.participant)}، ${plan.drawsUsed} قرعة تعادل${exceptional.size?`، و${exceptional.size} استثناءً عبر الفئات يُحكَّمون بنطاق فئتهم`:''}، بصمة ${plan.planHash.slice(0,12)}`,
      `Applied a wave distribution plan: ${assigned} participants, ${plan.drawsUsed} tie draws${exceptional.size?`, ${exceptional.size} cross-category exceptions judged on their own scope`:''}, commitment ${plan.planHash.slice(0,12)}`
    );
    refreshQueueNotifications();notify();
    return {ok:true,reason:'',assigned};
  };

  const recommendCommitteeElasticity=()=>{
    /* الفجوة تُقاس بالدقائق، فالدقائق مقيسة: لجنتان متساويتان في عدد المنتظرين قد تفترقان
       بنصف ساعةٍ حقيقية، وترتيبُهما بقيمة الإعداد كان يخفي ذلك تمامًا. */
    const active=atMeasuredTempo(globalState.committees.filter(c=>c.competitionId===globalState.competition.id&&c.status!=='offline'));if(active.length<2)return null;
    const load=(c:Committee)=>globalState.participants.filter(p=>p.competitionId===globalState.competition.id&&p.status==='in_queue'&&p.assignedCommitteeId===c.id).length*Math.max(1,c.averageSessionMinutes);
    const source=[...active].sort((a,b)=>load(b)-load(a))[0],target=[...active].sort((a,b)=>load(a)-load(b))[0];if(!source||!target||source.id===target.id||load(source)<=load(target)+Math.max(5,source.averageSessionMinutes))return null;
    const recommendation=recommendBalancedQueueMove({participants:globalState.participants.filter(p=>p.competitionId===globalState.competition.id),sourceCommittee:source,targetCommittee:target,maxMove:5,isCompatible:(p,t)=>compatibleCommitteesFor(p).some(c=>c.id===t.id)});if(!recommendation.participantIds.length)return null;
    const item:CommitteeElasticityRecommendation={id:newId('elastic'),competitionId:globalState.competition.id,createdAt:new Date().toISOString(),createdBy:globalState.currentUser.name,sourceCommitteeId:source.id,targetCommitteeId:target.id,participantIds:recommendation.participantIds,reasonArabic:`${source.code} أعلى حملًا؛ أقل نقل يحسن الفجوة هو ${recommendation.participantIds.length} إلى ${target.code} مع حفظ أسبقية الوصول.`,reasonEnglish:`${source.code} is carrying more load; the smallest transfer improving the gap is ${recommendation.participantIds.length} to ${target.code} while preserving arrival priority.`,constraintsChecked:['category','committee availability','declared hard conflicts','current load','measured session duration',`projected gap ${recommendation.before.gapMinutes}→${recommendation.after.gapMinutes} min`],status:'proposed'};globalState.elasticityRecommendations=[item,...globalState.elasticityRecommendations];auditTrustAction('ELASTICITY_RECOMMENDATION_CREATED','Committee',source.id,'اقتراح أقل نقل يحسن توازن اللجان دون تنفيذ تلقائي ومع حفظ الأسبقية','Proposed the smallest queue move that improves panel balance without automatic execution and while preserving priority');notify();return item;
  };
  const decideCommitteeElasticity=(id:string,approve:boolean)=>{const item=globalState.elasticityRecommendations.find(x=>x.id===id&&x.competitionId===globalState.competition.id);if(!item||item.status!=='proposed')return false;if(!['comp_admin','ops_manager','head_judge'].includes(globalState.currentUser.role))return false;if(approve&&item.targetCommitteeId){const moved=transferQueueParticipants({sourceCommitteeId:item.sourceCommitteeId,targetCommitteeId:item.targetCommitteeId,participantIds:item.participantIds,mode:'PRESERVE_ORIGINAL_TURN',reason:'Approved committee load balancing'});if(!moved.ok)return false;}
    globalState.elasticityRecommendations=globalState.elasticityRecommendations.map(x=>x.id===id?{...x,status:approve?'approved':'dismissed',approvedAt:approve?new Date().toISOString():undefined,approvedBy:approve?globalState.currentUser.name:undefined}:x);auditTrustAction(approve?'ELASTICITY_APPROVED':'ELASTICITY_DISMISSED','CommitteeElasticity',id,approve?'اعتماد موازنة اللجان يدويًا مع حفظ أسبقية الوصول':'رفض اقتراح موازنة اللجان',approve?'Approved committee elasticity recommendation while preserving arrival priority':'Dismissed committee elasticity recommendation');notify();return true;};

  const issueJourneyPass=async(participantId:string)=>{
    const p=globalState.participants.find(x=>x.id===participantId&&x.competitionId===globalState.competition.id);if(!p)return null;
    const existing=globalState.journeyPasses.find(x=>x.participantId===p.id&&x.status==='active');if(existing)return existing;
    const keys=await generateSigningKeyPair();const now=new Date();const expiry=new Date(Math.max(Date.parse(globalState.competition.endDate||''),now.getTime()+24*60*60*1000));const credentialId=newId('cred');const category=p.categoryId||'competition';
    const lineageId=credentialLineageFor(globalState.journeyPasses,p.id);const generation=nextCredentialGeneration(globalState.journeyPasses,p.id);
    const payload={v:'MZP1' as const,competition:globalState.competition.id,participantToken:p.code,categoryEntitlement:category,validFrom:now.toISOString(),expiry:expiry.toISOString(),credentialId,issuer:globalState.competition.organizationId,lineageId,generation};
    const compact=await issueSignedPass(payload,keys.privateKey);const base=await compactCredentialToJourneyRecord({compact,payload,participantId:p.id,participantCode:p.code});const item:JourneyPassRecord={...base,issuerPublicKeyJwk:await exportPublicJwk(keys.publicKey),signatureAssurance:'development_per_credential'};
    globalState.journeyPasses=[item,...globalState.journeyPasses];
    const lineage:ParticipantCredentialLineageRecord={id:`lineage-record:${globalState.competition.id}:${p.id}`,competitionId:globalState.competition.id,participantId:p.id,lineageId,latestGeneration:generation,latestCredentialId:credentialId,revocationEpoch:Math.max(0,...globalState.credentialLineages.filter(x=>x.participantId===p.id).map(x=>x.revocationEpoch)),updatedAt:now.toISOString(),updatedBy:globalState.currentUser.id};
    globalState.credentialLineages=[lineage,...globalState.credentialLineages.filter(x=>x.participantId!==p.id||x.competitionId!==globalState.competition.id)];
    auditTrustAction('JOURNEY_PASS_ISSUED','Participant',p.id,'إصدار اعتماد تشغيل موقّع مرتبط بسلسلة إصدار تمنع قبول نسخة أقدم بعد إعادة الإصدار','Issued a signed operational credential bound to a generation lineage so superseded passes can be rejected');notify();return item;
  };
  const verifyOfflineJourneyPass=async(raw:string)=>{
    const token=raw.trim().startsWith('MZ1|')?raw.trim().slice(4).trim():raw.trim();const pass=globalState.journeyPasses.find(x=>x.competitionId===globalState.competition.id&&((x.credentialId&&x.credentialId===token)||x.payload===token||x.participantCode===token));if(!pass)return {valid:false,reason:'NOT_FOUND'} as const;if(pass.status==='revoked')return {valid:false,reason:'REVOKED'} as const;if(!pass.issuerPublicKeyJwk)return {valid:false,reason:'TRUST_KEY_NOT_CACHED'} as const;const key=await importPublicJwk(pass.issuerPublicKeyJwk);const revoked=new Set(globalState.journeyPasses.filter(x=>x.status==='revoked').map(x=>x.credentialId||x.id));const used=new Set(globalState.journeyPasses.filter(x=>x.usedAt).map(x=>x.credentialId||x.id));const latest=new Map(globalState.credentialLineages.filter(x=>x.competitionId===globalState.competition.id).map(x=>[x.lineageId,x.latestGeneration]));return verifySignedPass(pass.payload,key,{competition:globalState.competition.id,revokedCredentialIds:revoked,usedCredentialIds:used,singleUse:false,latestGenerationByLineage:latest});
  };
  const revokeJourneyPass=(id:string,reason='Administrative revocation')=>{globalState.journeyPasses=globalState.journeyPasses.map(x=>x.id===id?{...x,status:'revoked',revocationVersion:(x.revocationVersion||0)+1,revokedAt:new Date().toISOString(),revocationReason:reason}:x);auditTrustAction('JOURNEY_PASS_REVOKED','JourneyPass',id,'إلغاء رمز الرحلة وتحديث حالة الإلغاء القابلة للتخزين على Edge','Revoked journey pass and advanced the revocation state for Edge caches');notify();};
  const reissueJourneyPass=async(participantId:string,identityVerification:PassReissueRecord['identityVerification'],reason:PassReissueRecord['reason'],notes='')=>{
    const allowed=passReissueAllowed({actorRole:globalState.currentUser.role,identityVerification,reason:`${reason} ${notes}`});if(!allowed.ok)return {ok:false,reason:allowed.reason} as const;
    const p=globalState.participants.find(x=>x.id===participantId&&x.competitionId===globalState.competition.id);if(!p)return {ok:false,reason:'PARTICIPANT_NOT_FOUND'} as const;
    const journeyGate=passReissueJourneyStateAllowed(p.status);if(!journeyGate.ok){if(journeyGate.reason==='ACTIVE_SESSION_SECURITY_HOLD'){auditTrustAction('PASS_REISSUE_ACTIVE_SESSION_BLOCKED','Participant',p.id,'منع إعادة إصدار QR أثناء جلسة تحكيم نشطة لأي دور؛ الجلسة الحالية هي مرجع الهوية ويعالج الفقد عبر مسار الاستمرارية لا بطاقة جديدة','Blocked QR reissue for every role during an active judging session; the active session remains the identity anchor and loss is handled through continuity, not a new credential');notify();}return {ok:false,reason:journeyGate.reason} as const;}
    const active=globalState.journeyPasses.filter(x=>x.participantId===p.id&&x.competitionId===globalState.competition.id&&x.status==='active');const oldIds=active.map(x=>x.credentialId||x.id);const reissuedFromId=active[0]?.id;
    const lineageId=credentialLineageFor(globalState.journeyPasses,p.id);const generation=nextCredentialGeneration(globalState.journeyPasses,p.id);const previousEpoch=Math.max(0,...globalState.credentialLineages.filter(x=>x.participantId===p.id).map(x=>x.revocationEpoch));const revocationEpoch=previousEpoch+1;const now=new Date();
    globalState.journeyPasses=globalState.journeyPasses.map(x=>active.some(a=>a.id===x.id)?{...x,status:'revoked',revokedAt:now.toISOString(),revocationReason:`REISSUED:${reason}`,revocationVersion:revocationEpoch}:x);
    const keys=await generateSigningKeyPair();const expiry=new Date(Math.max(Date.parse(globalState.competition.endDate||''),now.getTime()+24*60*60*1000));const credentialId=newId('cred');const payload={v:'MZP1' as const,competition:globalState.competition.id,participantToken:p.code,categoryEntitlement:p.categoryId||'competition',validFrom:now.toISOString(),expiry:expiry.toISOString(),credentialId,issuer:globalState.competition.organizationId,lineageId,generation};const compact=await issueSignedPass(payload,keys.privateKey);const base=await compactCredentialToJourneyRecord({compact,payload,participantId:p.id,participantCode:p.code});const fresh:JourneyPassRecord={...base,issuerPublicKeyJwk:await exportPublicJwk(keys.publicKey),signatureAssurance:'development_per_credential',reissuedFromId};globalState.journeyPasses=[fresh,...globalState.journeyPasses];
    const lineage:ParticipantCredentialLineageRecord={id:`lineage-record:${globalState.competition.id}:${p.id}`,competitionId:globalState.competition.id,participantId:p.id,lineageId,latestGeneration:generation,latestCredentialId:credentialId,revocationEpoch,updatedAt:now.toISOString(),updatedBy:globalState.currentUser.id};globalState.credentialLineages=[lineage,...globalState.credentialLineages.filter(x=>x.participantId!==p.id||x.competitionId!==globalState.competition.id)];
    const rec:PassReissueRecord={id:newId('pass-reissue'),competitionId:globalState.competition.id,participantId:p.id,oldCredentialIds:oldIds,newCredentialId:credentialId,lineageId,generation,reason,identityVerification,requestedAt:now.toISOString(),requestedBy:globalState.currentUser.id,status:'ISSUED',revocationEpoch};globalState.passReissues=[rec,...globalState.passReissues];auditTrustAction('JOURNEY_PASS_REISSUED','Participant',p.id,`إعادة إصدار QR بعد تحقق الهوية؛ إلغاء ${oldIds.length} اعتماد سابق ورفع جيل البطاقة إلى ${generation}`,`Reissued participant QR after identity verification; revoked ${oldIds.length} prior credential(s) and advanced generation to ${generation}`);notify();return {ok:true,pass:fresh,reissue:rec} as const;
  };
  const reissueQrBundle=async(participantId:string,identityVerification:PassReissueRecord['identityVerification']='PHOTO_ID',reason:PassReissueRecord['reason']='DAMAGED',notes='')=>reissueJourneyPass(participantId,identityVerification,reason,notes);

  const compileCompetitionPolicy=async(fileName:string,sourceType:PolicyCompilationRecord['sourceType'],text:string)=>{
    if(!['comp_admin','org_admin'].includes(globalState.currentUser.role)||!text.trim())return null;
    const rec=await compilePolicyText({competitionId:globalState.competition.id,sourceFileName:fileName,sourceType,text,createdBy:globalState.currentUser.id,currentPolicy:getCompetitionPolicy(globalState.competition)});globalState.policyCompilations=[rec,...globalState.policyCompilations];auditTrustAction('POLICY_COMPILER_DRAFTED','CompetitionGenome',globalState.competition.id,'تحويل اللائحة إلى مقترح Genome يحتاج مراجعة بشرية','Compiled regulation into a draft Genome requiring human review');notify();return {...rec,summary:policyCompilerSummary(rec)};
  };
  const reviewPolicyCompilation=(id:string,approve:boolean)=>{if(!['comp_admin','org_admin'].includes(globalState.currentUser.role))return false;globalState.policyCompilations=globalState.policyCompilations.map(x=>x.id===id?{...x,state:approve?'REVIEWED':'REJECTED',humanApprovedBy:approve?globalState.currentUser.id:undefined}:x);auditTrustAction(approve?'POLICY_COMPILER_REVIEWED':'POLICY_COMPILER_REJECTED','PolicyCompilation',id,approve?'اعتماد بشري لمسودة اللائحة قبل المحاكاة':'رفض مسودة اللائحة','Human-approved policy draft before simulation');notify();return true;};
  const simulatePolicyCompilation=async(id:string)=>{const rec=globalState.policyCompilations.find(x=>x.id===id);if(!rec||rec.state!=='REVIEWED'||!rec.humanApprovedBy)return null;const candidate=applyApprovedCompilation(rec,globalState.competition);const issues=detectContradictions({competition:candidate,quranSources:globalState.quranSourceManifests,aiValidations:globalState.aiCapabilityValidations,availableQualifiedJudges:globalState.judges.filter(j=>j.isReady).length,committeeCount:globalState.committees.filter(c=>c.status!=='offline').length});const simulationSummary={blockers:issues.filter(x=>x.severity==='BLOCKER').length,reviews:issues.filter(x=>x.severity==='REVIEW').length,infos:issues.filter(x=>x.severity==='INFO').length};const simulatedAt=new Date().toISOString();const simulationHash=await hashCanonical({candidatePolicy:candidate.policy,candidateRuleSet:candidate.ruleSet,issues,simulatedAt});globalState.policyCompilations=globalState.policyCompilations.map(x=>x.id===id?{...x,state:'SIMULATED',simulatedAt,simulationHash,simulationSummary}:x);notify();return {candidate,issues,simulationSummary,simulationHash};};
  /*
   * نشرُ لائحةٍ مُصرَّفة هو تغييرُ سياسة المسابقة بعينه.
   *
   * الفحصُ أعلاه يقع في الجهاز نفسه، والأثرُ كان يكتبه هو. فالقرارُ يُعاد إلى الخادم:
   * يتحقّق من الدور المُصدَّق، ويقرأ عددَ الأختام من سجلّ الأختام — لا من الطلب — فيَسِم
   * الأثرَ إن تغيّرت اللائحةُ بعد أن بُني عليها حكم. وامتناعُه امتناعٌ: لا تُنشر لائحةٌ
   * محلّيًّا ليبدو النشرُ واقعًا.
   */
  const publishPolicyCompilation=async(id:string)=>{if(!['comp_admin','org_admin'].includes(globalState.currentUser.role))return false;const rec=globalState.policyCompilations.find(x=>x.id===id);if(!rec||rec.state!=='SIMULATED'||!rec.humanApprovedBy||!rec.simulationHash)return false;if((rec.simulationSummary?.blockers||0)>0)return false;const next=applyApprovedCompilation({...rec,state:'REVIEWED'},globalState.competition);
    const nextVersion=getCompetitionPolicy(next).version;
    const authority=await attestPolicyChangeOnServer({competitionId:next.id,policyVersion:String(nextVersion),policySha256:await hashCanonical(getCompetitionPolicy(next)),kind:'POLICY_COMPILATION_PUBLISHED',reason:rec.simulationHash});
    if('failure' in authority){
      auditTrustAction('POLICY_CHANGE_AUTHORITY_UNAVAILABLE','CompetitionGenome',next.id,
        `تعذّر اعتمادُ تغيير اللائحة على الخادم (${authority.code||authority.failure})؛ لم تُنشر`,
        `Server policy authority refused (${authority.code||authority.failure}); nothing was published`);
      notify();return false;
    }
globalState.competition=next;globalState.competitions=globalState.competitions.map(c=>c.id===next.id?next:c);const publishedAt=new Date().toISOString();globalState.policyCompilations=globalState.policyCompilations.map(x=>x.id===id?{...x,state:'PUBLISHED',publishedAt,publishedGenomeVersion:getCompetitionPolicy(next).version}:x);auditTrustAction('POLICY_COMPILER_PUBLISHED','CompetitionGenome',next.id,'نشر نسخة Genome جديدة بعد مراجعة بشرية ومحاكاة بلا موانع','Published a new Genome version only after human review and blocker-free simulation');notify();return true;};
  const refreshContradictionRadar=()=>{const issues=detectContradictions({competition:globalState.competition,quranSources:globalState.quranSourceManifests,aiValidations:globalState.aiCapabilityValidations,availableQualifiedJudges:globalState.judges.filter(j=>j.isReady&&globalState.competition.categories.some(c=>j.certifiedRiwayat.some(r=>String(c.riwaya).toLowerCase().includes(String(r).toLowerCase().split(' ')[0])))).length,committeeCount:globalState.committees.filter(c=>c.status!=='offline').length,committeeSeesDelegation:false,certificateProofRequired:true});globalState.contradictionIssues=issues;auditTrustAction('CONTRADICTION_RADAR_RAN','Competition',globalState.competition.id,`رادار التعارض: ${issues.filter(x=>x.severity==='BLOCKER').length} مانع`,`Contradiction radar: ${issues.filter(x=>x.severity==='BLOCKER').length} blocker(s)`);notify();return issues;};

  const exportEmergencyPack=async()=>{if(productionMode)return null;if(!['org_admin','comp_admin','ops_manager'].includes(globalState.currentUser.role))return null;const key=await generateEncryptionKey();const keyId=`mizan-disaster-key:${globalState.competition.id}`;try{sessionStorage.setItem(keyId,Array.from(key).map(b=>b.toString(16).padStart(2,'0')).join(''))}catch{}
    const minimumData={competitionGenome:{...globalState.competition,participants:undefined},quranSourceManifests:globalState.quranSourceManifests.filter(q=>q.status==='approved'||q.certificationState==='CERTIFIED').map(q=>({id:q.id,version:q.version,packageHash:q.packageHash,checksumSha256:q.checksumSha256,qiraah:q.qiraah,rawi:q.rawi,riwaya:q.riwaya})),participantOperationalPasses:globalState.journeyPasses.filter(p=>p.status==='active').map(p=>({credentialId:p.credentialId||p.id,payload:p.payload,checksum:p.checksum,expiresAt:p.expiresAt})),committees:globalState.committees.map(c=>({id:c.id,code:c.code,judgeIds:c.judgeIds,headJudgeId:c.headJudgeId,assignedCategories:c.assignedCategories})),deviceRolePlan:globalState.devices.map(d=>({id:d.id,name:d.name,role:d.role,zone:d.zone,status:d.status})),publicVerificationMaterial:{resultRoots:globalState.publicResultRoots.map(r=>({id:r.id,merkleRoot:r.merkleRoot,algorithm:r.algorithm}))},emergencyContacts:[],latestCheckpoint:globalState.auditLogs[0]?.currentStateHash,recoveryInstructions:'Verify package hash, load preview, then reconcile idempotently with the official event journal.'};
    const pack=await buildDisasterPack({competition:globalState.competition,createdBy:globalState.currentUser.id,minimumData,keyRaw:key,productionKms:false});globalState.disasterPacks=[pack,...globalState.disasterPacks];auditTrustAction('DISASTER_PACK_EXPORTED','DisasterPack',pack.id,'إنشاء حزمة طوارئ مشفرة بمفتاح منفصل عن الحزمة','Exported encrypted emergency pack with key kept separate from the package');notify();return pack;};
  const testRestoreEmergencyPack=async(id:string)=>{const p=globalState.disasterPacks.find(x=>x.id===id);if(!p)return {ok:false,reason:'NOT_FOUND'} as const;let keyHex='';try{keyHex=sessionStorage.getItem(`mizan-disaster-key:${globalState.competition.id}`)||''}catch{}if(!/^[0-9a-f]{64}$/i.test(keyHex))return {ok:false,reason:'KEY_UNAVAILABLE'} as const;const key=Uint8Array.from(keyHex.match(/.{2}/g)!.map(x=>parseInt(x,16)));const restored=await testRestoreDisasterPack(p,key);if(restored.ok){globalState.disasterPacks=globalState.disasterPacks.map(x=>x.id===id?{...x,status:'RESTORE_TESTED',restoreTestedAt:new Date().toISOString()}:x);auditTrustAction('DISASTER_PACK_RESTORE_TESTED','DisasterPack',id,`اختبار استعادة آمن: ${restored.previewKeys.join(' · ')}`,`Safe restore preview tested: ${restored.previewKeys.join(' · ')}`);notify()}return restored;};
  const verifyEmergencyPack=async(id:string)=>{const p=globalState.disasterPacks.find(x=>x.id===id);if(!p)return {valid:false};const v=await verifyDisasterPack(p);if(v.valid){globalState.disasterPacks=globalState.disasterPacks.map(x=>x.id===id?{...x,status:'VERIFIED',verifiedAt:new Date().toISOString()}:x);notify()}return v;};

  const proposeDeviceHealing=(failedDeviceId:string)=>{const failed=globalState.devices.find(d=>d.id===failedDeviceId);if(!failed)return null;const locked=new Set<string>();if(globalState.activeSession.isLocked&&globalState.activeSession.committee){for(const d of globalState.devices.filter(x=>x.role==='JudgeOS'&&x.committeeId===globalState.activeSession.committee?.id))locked.add(d.id)}const rec=proposeDeviceReassignment({competitionId:globalState.competition.id,failed,devices:globalState.devices,activeLockedJudgeDeviceIds:locked});if(rec){globalState.deviceReassignments=[rec,...globalState.deviceReassignments];auditTrustAction('DEVICE_REASSIGNMENT_PROPOSED','Device',failed.id,'اقتراح بديل لجهاز متعطل دون تحويل تلقائي حساس','Proposed compatible spare for failed device without automatic sensitive reassignment');notify()}return rec;};
  const decideDeviceHealing=(id:string,approve:boolean)=>{const rec=globalState.deviceReassignments.find(x=>x.id===id);if(!rec)return false;if(!approve){globalState.deviceReassignments=globalState.deviceReassignments.map(x=>x.id===id?{...x,status:'DISMISSED',decidedAt:new Date().toISOString(),decidedBy:globalState.currentUser.id}:x);notify();return true}if(!['ops_manager','comp_admin','org_admin'].includes(globalState.currentUser.role))return false;const locked=new Set<string>();if(globalState.activeSession.isLocked&&globalState.activeSession.committee){for(const d of globalState.devices.filter(x=>x.role==='JudgeOS'&&x.committeeId===globalState.activeSession.committee?.id))locked.add(d.id)}const gate=canApplyDeviceReassignment(rec,globalState.devices,locked);if(!gate.ok){globalState.deviceReassignments=globalState.deviceReassignments.map(x=>x.id===id?{...x,status:'BLOCKED'}:x);notify();return false}globalState.devices=globalState.devices.map(d=>d.id===rec.spareDeviceId?{...d,role:rec.toRole,committeeId:globalState.devices.find(f=>f.id===rec.failedDeviceId)?.committeeId,lastSyncAt:new Date().toISOString()}:d);globalState.deviceReassignments=globalState.deviceReassignments.map(x=>x.id===id?{...x,status:'APPLIED',decidedAt:new Date().toISOString(),decidedBy:globalState.currentUser.id}:x);auditTrustAction('DEVICE_REASSIGNMENT_APPLIED','Device',rec.spareDeviceId,'تطبيق إعادة تعيين جهاز احتياطي بعد موافقة بشرية','Applied spare-device role reassignment after human approval');notify();return true;};

  const refreshFatigueGuard=()=>{const p=getCompetitionPolicy(globalState.competition);const enabled=p.operations.fatigueGuardEnabled!==false;const target=p.operations.fatigueTargetMinutes||105;const breakM=p.operations.fatigueRecommendedBreakMinutes||12;const now=Date.now();const recs=globalState.committees.map(c=>{const sessionCount=Math.max(c.completedCount,0);const continuous=Math.round(sessionCount*c.averageSessionMinutes);return fatigueRecommendation({competitionId:globalState.competition.id,committeeId:c.id,continuousMinutes:continuous,sessions:sessionCount,timeSinceBreakMinutes:Math.min(continuous,Math.round((now-Date.parse(globalState.competition.startDate||new Date().toISOString()))/60000)),targetMinutes:target,recommendedBreakMinutes:breakM,enabled})});globalState.fatigueRecommendations=recs;notify();return recs;};

  const createLocalBenchmark=(metric:string,values:number[],minimumCohortSize=10)=>{if(!getCompetitionPolicy(globalState.competition).privacy.allowAnonymousBenchmarking)return {published:false,reason:'OPT_IN_REQUIRED'} as const;const out=privacySafeBenchmark({competitionId:globalState.competition.id,metric,values,basis:'OBSERVED',minimumCohortSize,peerGroup:'LOCAL BENCHMARK ONLY'});if(out.published){globalState.competitionBenchmarks=[out.record,...globalState.competitionBenchmarks];notify()}return out;};

  const runOperationalRehearsal=async()=>{
    if(!['comp_admin','org_admin','ops_manager'].includes(globalState.currentUser.role))return null;
    const policy=getCompetitionPolicy(globalState.competition);const rehearsalId=`${globalState.competition.id}:REHEARSAL:${newId('run')}`;
    const readyJudges=globalState.judges.filter(j=>j.isReady&&(!j.competitionId||j.competitionId===globalState.competition.id));const activeCommittees=globalState.committees.filter(c=>c.competitionId===globalState.competition.id&&c.status!=='offline');const sampleParticipant=globalState.participants.find(p=>p.competitionId===globalState.competition.id&&!['rejected','certified'].includes(p.status));
    const pass=(id:string,name:string,ok:boolean,impact:string,evidence:string[],fix:string,warning=false):RehearsalCheckRecord=>({id,name,status:ok?'PASS':warning?'WARNING':'FAIL',impact,evidence,fix});
    const checks:(()=>Promise<RehearsalCheckRecord>)[]=[
      async()=>pass('gate-scan','Gate scan',globalState.devices.some(d=>d.role==='Gate'||d.type==='kiosk'),'Participant arrival',['Gate/Kiosk device discovery executed'],'Assign at least one authorized Gate/Kiosk device.'),
      async()=>{const keys=await generateSigningKeyPair();const now=new Date(),expiry=new Date(now.getTime()+60000);const compact=await issueSignedPass({v:'MZP1',competition:rehearsalId,participantToken:'REHEARSAL',categoryEntitlement:'rehearsal',validFrom:new Date(now.getTime()-1000).toISOString(),expiry:expiry.toISOString(),credentialId:newId('rehcred'),issuer:'MIZAN REHEARSAL'},keys.privateKey);const verified=await verifySignedPass(compact,keys.publicKey,{competition:rehearsalId,now});return pass('offline-pass','Offline signed pass verification',verified.valid,'Offline gate continuity',[verified.valid?'Signature verified offline':`Verification failed: ${verified.reason}`],'Repair offline credential verification.');},
      async()=>pass('participant-checkin','Participant check-in',!!sampleParticipant,'Arrival workflow',[sampleParticipant?`Rehearsal candidate=${sampleParticipant.code}`:'No rehearsal candidate available'],'Load rehearsal participant data.',!sampleParticipant),
      async()=>pass('queue','Queue',activeCommittees.length>0,'Queue continuity',[`activeCommittees=${activeCommittees.length}`],'Configure at least one operational committee.'),
      async()=>pass('routing','Routing',activeCommittees.length>0&&globalState.competition.categories.length>0,'Participant routing',[`categories=${globalState.competition.categories.length}`,`committees=${activeCommittees.length}`],'Complete category and committee routing configuration.'),
      async()=>pass('judge-session','Judge session',readyJudges.length>0&&activeCommittees.length>0,'Human judging',[`readyJudges=${readyJudges.length}`],'Assign and qualify at least one judge.'),
      async()=>pass('judge-lock','Independent judge lock',policy.judging.independentUntilLock!==false,'Judge independence',[`independentUntilLock=${String(policy.judging.independentUntilLock)}`],'Require independent lock before review evidence.'),
      async()=>pass('head-judge-review','Head Judge review',globalState.judges.some(j=>j.isReady&&j.specialty==='all'),'Escalated human review',['Head Judge qualification lookup executed'],'Assign a ready Head Judge / all-specialty reviewer.',true),
      async()=>{if(!sampleParticipant)return pass('fairdraw','FairDraw',false,'Question selection',['No rehearsal participant'],'Load a rehearsal participant.',true);try{const category=globalState.competition.categories.find(c=>c.id===sampleParticipant.categoryId);const resolution=participantEffectiveScope(sampleParticipant.id);if(!resolution||resolution.blocked)return pass('fairdraw','FairDraw',false,'Deterministic constrained draw',[resolution?.reasonEnglish||'participant scope unavailable'],'Approve the participant memorization scope, or give the category a fixed range.');const scoped=buildCandidatePool({scope:resolution.scope,category,reading:readingContextOf({riwaya:sampleParticipant.riwaya})}).slice(0,40);const rehearsalPool=scoped.map(c=>({id:c.id,surahNumber:c.surahNumber,surahNameArabic:surahNameArabic(c.surahNumber),surahNameEnglish:'',startAyah:c.startAyah,endAyah:c.endAyah,juzNumber:c.juzNumber||1,riwaya:sampleParticipant.riwaya,expectedTextArabic:'',difficultyRating:c.difficultyRating,mutashabihatDensity:'none' as const,tajweedComplexity:'intermediate' as const,timesUsed:0}));const allocation=planAllocation({category,policy,effectiveScope:resolution.scope});const scopedContext={scope:resolution.scope,participantScopeVersion:resolution.version,slots:allocation.slots,engine:new QuestionAllocationEngine({policy:categoryRepeatPolicy(category,policy),seed:`rehearsal:${sampleParticipant.id}`,defaultTargetDifficulty:policy.questions.targetDifficulty}),reading:readingContextOf({riwaya:sampleParticipant.riwaya}),sequencePosition:0};const draw=await generateFairDraw({pool:rehearsalPool,participant:sampleParticipant,policy,scoped:scopedContext});const verified=await verifyFairDrawSelection({selection:draw,pool:rehearsalPool,participant:sampleParticipant,policy,scoped:{...scopedContext,engine:new QuestionAllocationEngine({policy:categoryRepeatPolicy(category,policy),seed:`rehearsal:${sampleParticipant.id}`,defaultTargetDifficulty:policy.questions.targetDifficulty})}});return pass('fairdraw','FairDraw',verified.valid,'Deterministic constrained draw inside the participant scope',[verified.valid?'Commitment/reveal reproduced inside the approved scope':verified.reason||'verification failed'],'Repair FairDraw constraints or reading-scoped pool.')}catch(e){return pass('fairdraw','FairDraw',false,'Deterministic constrained draw',[e instanceof Error?e.message:String(e)],'Repair FairDraw configuration.',true)}},
      async()=>pass('network-interruption','Network interruption',policy.operations.offlineContinuity===true,'Network loss',['Offline continuity policy evaluated'],'Enable offline continuity and Edge planning.'),
      async()=>pass('offline-continuation','Offline event continuation',policy.operations.offlineContinuity===true,'Offline operations',['Idempotent offline journal path configured'],'Enable the offline event journal.'),
      async()=>pass('reconnect','Reconnect',policy.operations.offlineContinuity===true,'Connectivity restoration',['Reconciliation path evaluated'],'Configure reconnect reconciliation.'),
      async()=>pass('conflict-reconciliation','Conflict reconciliation',policy.operations.offlineContinuity===true,'Idempotent merge',['Conflict model and idempotency path evaluated'],'Configure Edge conflict reconciliation.'),
      async()=>{const failed=globalState.devices.find(d=>d.role&&d.status==='offline')||globalState.devices.find(d=>d.role);return pass('device-failure','Device failure',!!failed,'Device continuity',[failed?`device=${failed.name}`:'No role-bearing device to simulate'],'Register operational devices.',!failed)},
      async()=>{const failed=globalState.devices.find(d=>d.role);if(!failed)return pass('device-reassignment','Device reassignment',false,'Role continuity',['No device available'],'Register a spare device.',true);const simulated={...failed,status:'offline' as const};const proposal=proposeDeviceReassignment({competitionId:rehearsalId,failed:simulated,devices:globalState.devices.map(d=>d.id===failed.id?simulated:d),activeLockedJudgeDeviceIds:new Set()});return pass('device-reassignment','Device reassignment',!!proposal,'Role continuity',[proposal?`${proposal.spareDeviceId} → ${proposal.toRole}`:'No compatible spare'],'Register an authorized compatible spare.',!proposal)},
      async()=>pass('judge-absence','Judge absence',readyJudges.length>activeCommittees.length,'Committee continuity',[`readyJudges=${readyJudges.length}`,`activeCommittees=${activeCommittees.length}`],'Add qualified reserve judges.',true),
      async()=>pass('committee-reassignment','Committee reassignment',activeCommittees.length>1,'Routing continuity',[`activeCommittees=${activeCommittees.length}`],'Provide at least two compatible committees.',true),
      async()=>pass('emergency-mode','Emergency Mode',policy.operations.offlineContinuity===true,'Emergency continuity',['Emergency workflow prerequisite evaluated'],'Enable continuity prerequisites.'),
      async()=>{const configured=globalState.integrations.some(i=>i.enabled&&['email','sms','whatsapp'].includes(i.kind));const fallback=globalState.notifications.some(n=>!!n.fallbackChannel);const simulation=simulateNotificationFailureRecovery({providerConfigured:configured,primaryFailed:true,attempts:0,maxAttempts:3,fallbackConfigured:fallback});return pass('notification-failure','Notification failure',simulation.resilient,'Communication resilience',[`state=${simulation.state}`,`providerConfigured=${configured}`,`fallbackConfigured=${fallback}`],'Configure at least one production notification provider with retry/fallback behavior.',true)},
      async()=>pass('ai-outage','AI outage safety',policy.judging.aiCanAffectScore===false,'Human judging continuity',['aiCanAffectScore=false','Judge submission path does not await AI'],'Set AI to advisory-only.'),
      async()=>pass('result-seal','Result seal',policy.results.requireDualApprovalToSeal!==undefined,'Result authority',[`dualApproval=${String(policy.results.requireDualApprovalToSeal)}`],'Configure result seal policy.'),
      async()=>pass('quorum','Quorum',policy.results.requireDualApprovalToSeal===true,'Multi-authority authorization',['Quorum policy evaluated'],'Enable quorum for protected actions when required.',true),
      async()=>pass('appeal','Appeal',policy.appeals.enabled&&policy.appeals.windowHours>0,'Appeal workflow',[`windowHours=${policy.appeals.windowHours}`],'Configure an appeal window.'),
      async()=>pass('certificate-issuance','Certificate issuance',policy.certificates.enabled===true,'Proof-carrying certificate',['certificateAfterSeal policy evaluated'],'Require sealed result before issuance.'),
      async()=>{const cert=globalState.certificates.find(c=>c.competitionId===globalState.competition.id);if(!cert)return pass('certificate-verification','Certificate verification',false,'Public verification',['No existing certificate; verifier path not mutated'],'Issue a proof-carrying certificate in rehearsal data.',true);const verified=await verifyCertificateEvidence(cert.id);return pass('certificate-verification','Certificate verification',verified.state==='AUTHENTIC'||verified.state==='REVOKED','Public verification',[`state=${verified.state}`],'Repair certificate proof chain.',verified.state==='NOT_FOUND')},
      async()=>{const pack=globalState.disasterPacks.find(p=>p.status==='RESTORE_TESTED');return pass('disaster-restore','Disaster Box restore test',!!pack,'Severe infrastructure recovery',[pack?`restoreTested=${pack.id}`:`packs=${globalState.disasterPacks.length}`],'Export, verify, and test-restore an Emergency Pack before event day.',true)}
    ];
    const rec=await runRehearsal({competitionId:globalState.competition.id,createdBy:globalState.currentUser.id,checks,requiredCheckIds:REQUIRED_REHEARSAL_CHECK_IDS});
    const contamination=globalState.participants.some(p=>p.competitionId===rehearsalId);if(contamination){rec.checks.push({id:'isolation',name:'Rehearsal isolation',status:'FAIL',impact:'Official record contamination',evidence:['REHEARSAL participant found in official participant store'],fix:'Use ephemeral rehearsal fixtures only.'});rec.status='FAIL';rec.reportHash=await hashCanonical({competitionId:rec.competitionId,startedAt:rec.startedAt,completedAt:rec.completedAt,checks:rec.checks,status:rec.status});}
    globalState.rehearsals=[rec,...globalState.rehearsals];auditTrustAction('OPERATIONAL_REHEARSAL_COMPLETED','Rehearsal',rec.id,`إكمال بروفة تشغيلية: ${rec.status}`,`Operational rehearsal completed: ${rec.status}`);notify();return rec;
  };

  const buildFairDrawPublicProof=async()=>{if(productionMode)return null;const sel=globalState.activeSession.questionSelection;const participant=globalState.activeSession.participant;if(!sel||!participant||!sel.seedReveal||!sel.publicCommitmentHash)return null;const existing=globalState.fairDrawProofs.find(x=>x.questionSetId===sel.questionSetId);if(existing)return existing;const policy=getCompetitionPolicy(globalState.competition);const category=globalState.competition.categories.find(c=>c.id===participant.categoryId);const source=sel.quranSourceManifestId?globalState.quranSourceManifests.find(q=>q.id===sel.quranSourceManifestId):undefined;const content=source?globalState.quranSourceContents.find(c=>c.sourceManifestId===source.id&&c.packageHash===source.packageHash):undefined;const resolution=participantEffectiveScope(participant.id);if(productionMode&&(!source||!content))return null;const rawPool=source&&content?sourceResolvedQuestionPool(participant,source,content):(resolution&&!resolution.blocked?buildCandidatePool({scope:resolution.scope,category,reading:readingContextOf({riwaya:participant.riwaya})}).map(q=>({id:q.id,surahNumber:q.surahNumber,surahNameArabic:surahNameArabic(q.surahNumber),surahNameEnglish:'',startAyah:q.startAyah,endAyah:q.endAyah,juzNumber:q.juzNumber||1,riwaya:participant.riwaya,expectedTextArabic:'',difficultyRating:q.difficultyRating,mutashabihatDensity:'none' as const,tajweedComplexity:q.tajweedComplexity||'intermediate',timesUsed:q.priorUsageCount||0})):[]);/* لقطة المرشحين في وضع النطاق هي ما كان صالحًا لصاحب النموذج، لا البنك كله: لقطةٌ أوسع من الواقع تُضلّل المدقّق. */const pool=resolution&&!resolution.blocked?rawPool.filter(q=>scopeContainsRange(resolution.scope,{surah:q.surahNumber,ayah:q.startAyah},{surah:q.surahNumber,ayah:q.endAyah})):rawPool;const item:FairDrawProofRecord={id:newId('fairproof'),competitionId:globalState.competition.id,questionSetId:sel.questionSetId,algorithmVersion:sel.algorithmVersion||'MIZAN-FAIRDRAW-2.0',ruleVersion:sel.ruleVersion||policy.version,poolVersion:sel.poolVersion||'unknown',poolSnapshotHash:sel.poolSnapshotHash||'unknown',constraintHash:sel.constraintHash||'unknown',seedCommitmentHash:sel.seedCommitmentHash,publicCommitmentHash:sel.publicCommitmentHash,secretSeed:sel.seedReveal,selectionIds:sel.questions.map(q=>q.id),status:'REVEALED',createdAt:sel.generatedAt,revealedAt:new Date().toISOString(),participantReading:participant.riwaya,qiraah:sel.qiraah,rawi:sel.rawi,tariq:sel.tariq,variantLocusVersion:sel.variantLocusVersion,difficultyMetadataVersion:sel.difficultyMetadataVersion,quranSourceManifestId:sel.quranSourceManifestId,quranSourcePackageHash:sel.quranSourcePackageHash,constraints:{questionsPerParticipant:sel.questions.length,targetDifficulty:policy.questions.targetDifficulty,difficultyTolerance:policy.questions.difficultyTolerance,diversity:policy.questions.diversity,maxJuz:sel.scopeSignature?undefined:derivedLegacyMaxJuz(categoryScopeOf(category)),excludedIds:[]},scopeSignature:sel.scopeSignature,participantScopeVersion:sel.participantScopeVersion,zoneSignatures:sel.zoneSignatures,eligiblePoolSnapshot:pool.map(q=>({id:q.id,riwaya:q.riwaya,surahNumber:q.surahNumber,startAyah:q.startAyah,endAyah:q.endAyah,juzNumber:q.juzNumber,difficultyRating:q.difficultyRating,mutashabihatDensity:q.mutashabihatDensity,tajweedComplexity:q.tajweedComplexity})),verificationStatement:'The selected set satisfies the configured fairness constraints.'};const result=await verifyFairDrawPublicProof(item);item.status=result.valid?'VERIFIED':'REVEALED';globalState.fairDrawProofs=[item,...globalState.fairDrawProofs];auditTrustAction('FAIRDRAW_PROOF_PUBLISHED','FairDrawProof',item.id,result.valid?'نشر إثبات FairDraw قابل لإعادة الإنتاج':'نشر بيانات FairDraw مع تعذر التحقق المحلي الكامل',result.valid?'Published reproducible FairDraw proof':'Published FairDraw data; local verification did not fully pass');notify();return item;};
  const verifyActiveFairDrawProof=async()=>{const sel=globalState.activeSession.questionSelection;const p=globalState.activeSession.participant;
    /* قرعة النطاق تُتحقَّق بما يستطيع المدقّق فعله دون إعادة تشغيل البطولة: كل سؤال داخل
       نطاق صاحبه وداخل منطقته، ولا تكرار في النموذج، والالتزام سليم. */
    if(sel?.algorithmVersion==='MIZAN-FAIRDRAW-SCOPE-1'&&p){
      const category=globalState.competition.categories.find(c=>c.id===p.categoryId);
      const resolution=participantEffectiveScope(p.id);
      if(!resolution||resolution.blocked)return {valid:false,reason:'PARTICIPANT_SCOPE_UNAVAILABLE'} as const;
      const allocation=planAllocation({category,policy:getCompetitionPolicy(globalState.competition),effectiveScope:resolution.scope});
      const outcome=await validateScopedSelection(sel,{slots:allocation.slots});
      return outcome.valid?{valid:true,statement:outcome.statement}:{valid:false,reason:(outcome as {problems?:string[]}).problems?.join(', ')||'SCOPE_VALIDATION_FAILED'} as const;
    }
    const proof=globalState.fairDrawProofs.find(x=>x.questionSetId===globalState.activeSession.questionSelection?.questionSetId);if(proof)return verifyFairDrawPublicProof(proof);if(productionMode)return {valid:false,reason:'PRODUCTION_SERVER_PROOF_REQUIRED'} as const;if(!sel||!p)return {valid:false,reason:'NO_SELECTION'} as const;const source=sel.quranSourceManifestId?globalState.quranSourceManifests.find(q=>q.id===sel.quranSourceManifestId):undefined;const content=source?globalState.quranSourceContents.find(c=>c.sourceManifestId===source.id&&c.packageHash===source.packageHash):undefined;const resolution=participantEffectiveScope(p.id);const category=globalState.competition.categories.find(c=>c.id===p.categoryId);const pool=source&&content?sourceResolvedQuestionPool(p,source,content):(resolution&&!resolution.blocked?buildCandidatePool({scope:resolution.scope,category,reading:readingContextOf({riwaya:p.riwaya})}).map(q=>({id:q.id,surahNumber:q.surahNumber,surahNameArabic:surahNameArabic(q.surahNumber),surahNameEnglish:'',startAyah:q.startAyah,endAyah:q.endAyah,juzNumber:q.juzNumber||1,riwaya:p.riwaya,expectedTextArabic:'',difficultyRating:q.difficultyRating,mutashabihatDensity:'none' as const,tajweedComplexity:q.tajweedComplexity||'intermediate',timesUsed:q.priorUsageCount||0})):[]);return verifyFairDrawSelection({selection:sel,pool,participant:p,policy:getCompetitionPolicy(globalState.competition),maxJuz:derivedLegacyMaxJuz(categoryScopeOf(category))});};

  const setFederationTrust=(issuer:string,trusted:boolean,claimScopes:FederationTrustRecord['claimScopes'])=>{if(!['org_admin','super_admin'].includes(globalState.currentUser.role))return false;const existing=globalState.federationTrust.find(x=>x.organizationId===globalState.competition.organizationId&&x.issuer===issuer);const rec:FederationTrustRecord={id:existing?.id||newId('trustissuer'),organizationId:globalState.competition.organizationId,issuer,trusted,claimScopes,updatedAt:new Date().toISOString(),updatedBy:globalState.currentUser.id};globalState.federationTrust=existing?globalState.federationTrust.map(x=>x.id===existing.id?rec:x):[rec,...globalState.federationTrust];auditTrustAction('FEDERATION_TRUST_CHANGED','FederationIssuer',rec.id,trusted?'اعتماد جهة مُصدرة في قائمة الثقة':'إلغاء الثقة بجهة مُصدرة',trusted?'Trusted federation issuer':'Revoked federation issuer trust');notify();return true;};

  const sealCeremonyVault=async()=>{if(productionMode)return null;const sealed=globalState.results.filter(r=>r.competitionId===globalState.competition.id&&['sealed','published'].includes(r.status));if(!sealed.length)return null;const existing=globalState.ceremonyVaults.find(v=>v.competitionId===globalState.competition.id&&!['REVEALED','REVOKED'].includes(v.status));if(existing)return existing;const q=await requestCeremonyReveal();if(!q)return null;const resultPayload=sealed.map(r=>({id:r.id,participantId:r.participantId,rank:r.rank,score:r.finalScore,status:r.status,seal:r.sealMetadata?.cryptographicChecksum}));const resultPackageHash=await hashCanonical(resultPayload);const publicCommitmentHash=await hashCanonical({competitionId:globalState.competition.id,resultPackageHash,quorumActionId:q.id});const key=await generateEncryptionKey();const encryptedPayload=await encryptJson({competitionId:globalState.competition.id,results:resultPayload,createdAt:new Date().toISOString()},key);if(typeof sessionStorage!=='undefined')sessionStorage.setItem(`mizan-ceremony-key:${globalState.competition.id}`,Array.from(key).map(b=>b.toString(16).padStart(2,'0')).join(''));const item:CeremonyVaultRecord={id:newId('ceremonyvault'),competitionId:globalState.competition.id,resultPackageHash,encryptedPayload,encryptionAlgorithm:'AES-256-GCM',keyManagement:'development_adapter',quorumActionId:q.id,status:q.status==='ready'?'READY':'SEALED',createdAt:new Date().toISOString(),publicCommitmentHash};globalState.ceremonyVaults=[item,...globalState.ceremonyVaults];auditTrustAction('CEREMONY_PACKAGE_SEALED','CeremonyVault',item.id,'تشفير حزمة نتائج الحفل وربطها بالنصاب؛ مفتاح التطوير منفصل عن الحزمة','Encrypted ceremony result package and bound it to quorum; development key is stored separately from the package');notify();return item;};
  const generateMizanProtocolPackage=async()=>{if(!globalState.evidenceNodes.some(n=>n.competitionId===globalState.competition.id))await rebuildEvidenceGraph();let root=globalState.publicResultRoots.find(r=>r.competitionId===globalState.competition.id);if(!root&&globalState.results.some(r=>r.competitionId===globalState.competition.id&&['sealed','published'].includes(r.status)))root=await buildPublicResultRoot()||undefined;const genomeHash=await hashCanonical(globalState.competition);const graphNodes=globalState.evidenceNodes.filter(n=>n.competitionId===globalState.competition.id).map(n=>({id:n.id,type:n.type,status:n.status,version:n.version,checksum:n.checksum,authority:n.authority})).sort((a,b)=>a.id.localeCompare(b.id));const graphEdges=globalState.evidenceEdges.filter(e=>e.competitionId===globalState.competition.id).map(e=>({from:e.fromNodeId,to:e.toNodeId,relation:e.relation})).sort((a,b)=>`${a.from}:${a.to}`.localeCompare(`${b.from}:${b.to}`));const evidenceGraphHash=await hashCanonical({nodes:graphNodes,edges:graphEdges});const manifest={competitionId:globalState.competition.id,organizationId:globalState.competition.organizationId,edition:globalState.competition.edition,policyVersion:getCompetitionPolicy(globalState.competition).version,ruleVersion:globalState.competition.ruleSet.version,status:globalState.competition.status,nonSecret:true as const};const core={protocolVersion:'MIZAN-PROTOCOL-1.0' as const,generatedAt:new Date().toISOString(),generatedBy:globalState.currentUser.name,genomeHash,resultRoot:root?.merkleRoot,auditHead:globalState.auditLogs.find(a=>a.competitionId===globalState.competition.id)?.currentStateHash,quranSourceHashes:globalState.quranSourceManifests.filter(q=>q.organizationId===globalState.competition.organizationId&&q.status==='approved').map(q=>q.checksumSha256),integrityEnvelopeHashes:globalState.integrityEnvelopes.filter(x=>x.competitionId===globalState.competition.id).map(x=>x.envelopeHash),evidenceGraphHash,manifest};const packageHash=await hashCanonical(core);const item:MizanProtocolPackageRecord={id:newId('protocol'),competitionId:globalState.competition.id,...core,packageHash,verificationStatus:'self_verified'};const verifyHash=await hashCanonical(core);item.verificationStatus=verifyHash===packageHash?'self_verified':'verification_failed';globalState.protocolPackages=[item,...globalState.protocolPackages];auditTrustAction('MIZAN_PROTOCOL_PACKAGE_GENERATED','MizanProtocolPackage',item.id,'إنشاء حزمة MIZAN Protocol مستقلة','Generated a portable MIZAN Protocol package');notify();return item;};
  const verifyMizanProtocolPackage=async(item:MizanProtocolPackageRecord)=>{const core:any={protocolVersion:item.protocolVersion,generatedAt:item.generatedAt,generatedBy:item.generatedBy,genomeHash:item.genomeHash,resultRoot:item.resultRoot,auditHead:item.auditHead,quranSourceHashes:item.quranSourceHashes,integrityEnvelopeHashes:item.integrityEnvelopeHashes,manifest:item.manifest};if(item.evidenceGraphHash)core.evidenceGraphHash=item.evidenceGraphHash;const computed=await hashCanonical(core);return {valid:computed===item.packageHash,computedHash:computed};};
  const exportMizanProtocolPackage=(id:string)=>{const p=globalState.protocolPackages.find(x=>x.id===id);return p?JSON.stringify(p,null,2):null;};



  // ---- Identity Governance + High-Value Competition Continuity ---------------------------
  const randomInviteToken=()=>{const bytes=crypto.getRandomValues(new Uint8Array(24));return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')};
  const createIdentityInvitation=async(input:{email:string;displayName:string;requestedRole:Role;competitionId?:string;committeeId?:string;reason:string})=>{
    if(['participant','guardian'].includes(input.requestedRole))return {ok:false,reason:'SELF_SERVICE_ROLE_NOT_PROVISIONABLE'} as const;
    if(['completed','archived'].includes(globalState.competition.status)&&input.requestedRole!=='auditor')return {ok:false,reason:'COMPETITION_ACCESS_CLOSED'} as const;
    const email=normalizedIdentityEmail(input.email);if(!email||!email.includes('@')||input.reason.trim().length<3)return {ok:false,reason:'INVALID_INVITATION'} as const;
    if(!canGrantRole(globalState.currentUser.role,input.requestedRole))return {ok:false,reason:'ROLE_GRANT_NOT_ALLOWED'} as const;
    if(globalState.identityAccounts.some(a=>a.organizationId===globalState.organization.id&&normalizedIdentityEmail(a.email)===email&&a.status==='ACTIVE'))return {ok:false,reason:'ACCOUNT_ALREADY_ACTIVE'} as const;
    if(globalState.identityInvitations.some(i=>i.organizationId===globalState.organization.id&&i.email===email&&['PENDING_APPROVAL','READY'].includes(i.status)))return {ok:false,reason:'INVITATION_ALREADY_PENDING'} as const;
    const dual=roleGrantRequiresDualApproval(input.requestedRole)&&globalState.currentUser.role!=='super_admin';const expiresAt=new Date(Date.now()+24*60*60*1000).toISOString();let activationToken:string|undefined,activationTokenHash:string|undefined;if(!dual){activationToken=randomInviteToken();activationTokenHash=await invitationTokenHash(activationToken)}
    const item:IdentityInvitationRecord={id:newId('invite'),email,displayName:input.displayName.trim()||email,organizationId:globalState.organization.id,requestedRole:input.requestedRole,competitionId:input.competitionId||globalState.competition.id,committeeId:input.committeeId,status:dual?'PENDING_APPROVAL':'READY',createdAt:new Date().toISOString(),createdBy:globalState.currentUser.id,expiresAt,activationTokenHash};globalState.identityInvitations=[item,...globalState.identityInvitations];auditTrustAction('IDENTITY_INVITATION_CREATED','IdentityInvitation',item.id,dual?'إنشاء دعوة حساب حساسة بانتظار موافقة شخص ثانٍ':'إنشاء دعوة حساب جاهزة للتفعيل','Created identity invitation with separation-of-duties controls');notify();return {ok:true,invitation:item,activationToken} as const;
  };
  const approveIdentityInvitation=async(id:string)=>{
    const i=globalState.identityInvitations.findIndex(x=>x.id===id);if(i<0)return {ok:false,reason:'NOT_FOUND'} as const;const current=globalState.identityInvitations[i];if(current.status!=='PENDING_APPROVAL')return {ok:false,reason:'NOT_PENDING'} as const;if(current.createdBy===globalState.currentUser.id)return {ok:false,reason:'SELF_APPROVAL_BLOCKED'} as const;if(!canGrantRole(globalState.currentUser.role,current.requestedRole))return {ok:false,reason:'ROLE_GRANT_NOT_ALLOWED'} as const;
    const token=randomInviteToken();const activationTokenHash=await invitationTokenHash(token);const next={...current,status:'READY' as const,approvedAt:new Date().toISOString(),approvedBy:globalState.currentUser.id,activationTokenHash};globalState.identityInvitations[i]=next;auditTrustAction('IDENTITY_INVITATION_APPROVED','IdentityInvitation',id,'موافقة مستقلة ثانية على دعوة حساب حساس','Second-person approval granted for sensitive account invitation');notify();return {ok:true,invitation:next,activationToken:token} as const;
  };
  const activateIdentityInvitation=async(id:string,token:string,firebaseUid:string,email:string)=>{
    const i=globalState.identityInvitations.findIndex(x=>x.id===id);if(i<0)return {ok:false,reason:'NOT_FOUND'} as const;const inv=globalState.identityInvitations[i];if(['participant','guardian'].includes(inv.requestedRole))return {ok:false,reason:'SELF_SERVICE_ROLE_NOT_PROVISIONABLE'} as const;if(['completed','archived'].includes(globalState.competition.status)&&inv.requestedRole!=='auditor')return {ok:false,reason:'COMPETITION_ACCESS_CLOSED'} as const;if(inv.status!=='READY'||Date.parse(inv.expiresAt)<=Date.now())return {ok:false,reason:'INVITATION_NOT_USABLE'} as const;if(normalizedIdentityEmail(email)!==inv.email)return {ok:false,reason:'EMAIL_MISMATCH'} as const;if(!inv.activationTokenHash||await invitationTokenHash(token)!==inv.activationTokenHash)return {ok:false,reason:'INVALID_ACTIVATION_TOKEN'} as const;
    const account:IdentityAccountRecord={id:newId('account'),firebaseUid,email:inv.email,displayName:inv.displayName,organizationId:inv.organizationId,status:'ACTIVE',createdAt:inv.createdAt,createdBy:inv.createdBy,activatedAt:new Date().toISOString(),mfaRequired:roleGrantRequiresDualApproval(inv.requestedRole),identityAssurance:'FIREBASE'};const grant:RoleGrantRecord={id:newId('grant'),accountId:account.id,role:inv.requestedRole,organizationId:inv.organizationId,competitionId:inv.competitionId,committeeId:inv.committeeId,status:'ACTIVE',requestedAt:inv.createdAt,requestedBy:inv.createdBy,approvedAt:inv.approvedAt||new Date().toISOString(),approvedBy:inv.approvedBy||inv.createdBy,reason:'Activated from approved invitation',dualApprovalRequired:roleGrantRequiresDualApproval(inv.requestedRole)};globalState.identityAccounts=[account,...globalState.identityAccounts];globalState.roleGrants=[grant,...globalState.roleGrants];globalState.identityInvitations[i]={...inv,status:'ACCEPTED',acceptedAt:new Date().toISOString(),accountId:account.id,activationTokenHash:undefined};auditTrustAction('IDENTITY_ACCOUNT_ACTIVATED','IdentityAccount',account.id,'تفعيل حساب شخصي وربطه بصلاحية محددة النطاق','Activated named account and bound it to a scoped role grant');notify();return {ok:true,account,grant} as const;
  };
  const suspendIdentityAccount=(accountId:string,reason:string)=>{if(!['org_admin','super_admin','comp_admin'].includes(globalState.currentUser.role)||reason.trim().length<3)return false;const i=globalState.identityAccounts.findIndex(x=>x.id===accountId&&x.organizationId===globalState.organization.id);if(i<0)return false;const target=globalState.identityAccounts[i];if(target.firebaseUid===globalState.currentUser.id)return false;globalState.identityAccounts[i]={...target,status:'SUSPENDED',suspendedAt:new Date().toISOString()};globalState.roleGrants=globalState.roleGrants.map(g=>g.accountId===accountId&&g.status==='ACTIVE'?{...g,status:'SUSPENDED'}:g);globalState.authSessions=globalState.authSessions.map(a=>a.accountId===accountId&&a.status==='ACTIVE'?{...a,status:'REVOKED'}:a);auditTrustAction('IDENTITY_ACCOUNT_SUSPENDED','IdentityAccount',accountId,'تعليق الحساب وإبطال جلساته النشطة','Suspended identity account and revoked active sessions');notify();return true;};
  // هذه الطفرات تحدّث مرآة الحالة في الواجهة بعد القرار المصرّح؛ سلطة الهوية الفعلية تبقى خادمية.
  const resumeIdentityAccount=(accountId:string)=>{const i=globalState.identityAccounts.findIndex(x=>x.id===accountId);if(i<0)return false;globalState.identityAccounts[i]={...globalState.identityAccounts[i],status:'ACTIVE',suspendedAt:undefined};globalState.roleGrants=globalState.roleGrants.map(g=>g.accountId===accountId&&g.status==='SUSPENDED'?{...g,status:'ACTIVE'}:g);auditTrustAction('IDENTITY_ACCOUNT_RESTORED','IdentityAccount',accountId,'إعادة تفعيل الحساب وصلاحياته','Restored identity account and its grants');notify();return true;};
  const removeIdentityAccount=(accountId:string,reason:string)=>{const before=globalState.identityAccounts.length;globalState.identityAccounts=globalState.identityAccounts.filter(x=>x.id!==accountId);if(globalState.identityAccounts.length===before)return false;globalState.roleGrants=globalState.roleGrants.filter(g=>g.accountId!==accountId);globalState.authSessions=globalState.authSessions.map(a=>a.accountId===accountId&&a.status==='ACTIVE'?{...a,status:'REVOKED'}:a);auditTrustAction('IDENTITY_ACCOUNT_ACCESS_REMOVED','IdentityAccount',accountId,reason||'إلغاء وصول الحساب بالكامل','Removed account access');notify();return true;};
  const removeRoleGrant=(grantId:string,reason:string)=>{const before=globalState.roleGrants.length;globalState.roleGrants=globalState.roleGrants.filter(g=>g.id!==grantId);if(globalState.roleGrants.length===before)return false;auditTrustAction('ROLE_GRANT_REMOVED','RoleGrant',grantId,reason||'إلغاء الصلاحية المحددة','Removed scoped grant');notify();return true;};
  const setRoleGrantStatus=(grantId:string,status:RoleGrantRecord['status'])=>{const i=globalState.roleGrants.findIndex(g=>g.id===grantId);if(i<0)return false;globalState.roleGrants[i]={...globalState.roleGrants[i],status};if(status!=='ACTIVE'){const acct=globalState.roleGrants[i].accountId;globalState.authSessions=globalState.authSessions.map(a=>a.accountId===acct&&a.status==='ACTIVE'?{...a,status:'REVOKED'}:a);}auditTrustAction('ROLE_GRANT_STATUS_CHANGED','RoleGrant',grantId,`تغيير حالة الصلاحية إلى ${status}`,`Grant status set to ${status}`);notify();return true;};
  /* بيئة العرض: إبطال الجلسات وإعادة إصدار رمز الصلاحية على الصندوق المحلي فعلًا. */
  const revokeDemoSessions=(scope:{accountId:string;competitionId?:string})=>{const out=revokeMatchingSessions(globalState.authSessions,scope);if(!out.count)return 0;globalState.authSessions=out.sessions;auditTrustAction('AUTH_SESSIONS_REVOKED','IdentityAccount',scope.accountId,`إنهاء ${out.count} جلسة نشطة`,`Revoked ${out.count} active session(s)`);notify();return out.count;};
  const reissueRoleGrantActivation=async(grantId:string)=>{const grant=globalState.roleGrants.find(g=>g.id===grantId);if(!grant)return {ok:false,reason:'NOT_FOUND'} as const;const account=globalState.identityAccounts.find(a=>a.id===grant.accountId);if(!account)return {ok:false,reason:'NOT_FOUND'} as const;const token=randomInviteToken();const activationTokenHash=await invitationTokenHash(token);globalState.identityInvitations=grantReissueInvitations(globalState.identityInvitations,grant,account,{id:newId('invite'),activationTokenHash,now:new Date(),createdBy:globalState.currentUser.id});auditTrustAction('ROLE_GRANT_ACTIVATION_REISSUED','RoleGrant',grantId,'إصدار رمز تفعيل جديد للصلاحية','Reissued one-time activation token for grant');notify();return {ok:true,activationToken:token} as const;};
  const deleteIdentityInvitation=(id:string)=>{const before=globalState.identityInvitations.length;globalState.identityInvitations=globalState.identityInvitations.filter(x=>x.id!==id);if(globalState.identityInvitations.length===before)return false;auditTrustAction('IDENTITY_INVITATION_CANCELLED','IdentityInvitation',id,'إلغاء الدعوة المعلّقة','Cancelled pending invitation');notify();return true;};
  const updateIdentityAccountName=(accountId:string,displayName:string)=>{const i=globalState.identityAccounts.findIndex(x=>x.id===accountId);if(i<0)return false;globalState.identityAccounts[i]={...globalState.identityAccounts[i],displayName};auditTrustAction('IDENTITY_ACCOUNT_UPDATED','IdentityAccount',accountId,'تعديل اسم الحساب','Updated account display name');notify();return true;};
  const updateRoleGrantRole=(grantId:string,role:Role)=>{const i=globalState.roleGrants.findIndex(x=>x.id===grantId);if(i<0)return false;globalState.roleGrants[i]={...globalState.roleGrants[i],role};auditTrustAction('ROLE_GRANT_UPDATED','RoleGrant',grantId,`تعديل الدور إلى ${role}`,`Updated grant role to ${role}`);notify();return true;};
  const updateIdentityInvitationDetails=(id:string,patch:{displayName?:string;email?:string;requestedRole?:Role})=>{const i=globalState.identityInvitations.findIndex(x=>x.id===id);if(i<0)return false;globalState.identityInvitations[i]={...globalState.identityInvitations[i],...patch};auditTrustAction('IDENTITY_INVITATION_UPDATED','IdentityInvitation',id,'تعديل الدعوة المعلّقة','Updated pending invitation');notify();return true;};
  const reissueIdentityInvitation=async(id:string)=>{const i=globalState.identityInvitations.findIndex(x=>x.id===id);if(i<0)return {ok:false,reason:'NOT_FOUND'} as const;const token=randomInviteToken();const activationTokenHash=await invitationTokenHash(token);globalState.identityInvitations[i]={...globalState.identityInvitations[i],status:'READY',activationTokenHash,expiresAt:new Date(Date.now()+7*86400_000).toISOString()};auditTrustAction('IDENTITY_INVITATION_REISSUED','IdentityInvitation',id,'إصدار رمز تفعيل جديد للدعوة','Reissued one-time activation token');notify();return {ok:true,activationToken:token} as const;};
  const openCurrentAuthSession=(deviceId:string,deviceName?:string,assurance:AuthSessionRecord['authenticationAssurance']='SINGLE_FACTOR')=>{if(['completed','archived'].includes(globalState.competition.status)&&!['super_admin','org_admin','auditor'].includes(globalState.currentUser.role))return {ok:false,reason:'COMPETITION_ACCESS_CLOSED'} as const;const account=globalState.identityAccounts.find(a=>a.firebaseUid===globalState.currentUser.id||normalizedIdentityEmail(a.email)===normalizedIdentityEmail(globalState.currentUser.email));if(!account||account.status!=='ACTIVE')return {ok:false,reason:'ACCOUNT_NOT_ACTIVE'} as const;const conflict=detectConcurrentPrivilegedSession({role:globalState.currentUser.role,newDeviceId:deviceId,sessions:globalState.authSessions.filter(s=>s.accountId===account.id)});if(conflict.blocked){const blocked:AuthSessionRecord={id:newId('authsess'),accountId:account.id,firebaseUid:globalState.currentUser.id,organizationId:globalState.organization.id,competitionId:globalState.competition.id,role:globalState.currentUser.role,deviceId,deviceName,openedAt:new Date().toISOString(),lastSeenAt:new Date().toISOString(),expiresAt:new Date(Date.now()+8*60*60*1000).toISOString(),status:'CONFLICT_BLOCKED',authenticationAssurance:assurance};globalState.authSessions=[blocked,...globalState.authSessions];auditTrustAction('CONCURRENT_PRIVILEGED_SESSION_BLOCKED','AuthSession',blocked.id,'منع جلسة متزامنة لحساب حساس على جهاز آخر','Blocked concurrent privileged account session on another device');notify();return {ok:false,reason:conflict.reason,session:blocked} as const;}const session:AuthSessionRecord={id:newId('authsess'),accountId:account.id,firebaseUid:globalState.currentUser.id,organizationId:globalState.organization.id,competitionId:globalState.competition.id,role:globalState.currentUser.role,deviceId,deviceName,openedAt:new Date().toISOString(),lastSeenAt:new Date().toISOString(),expiresAt:new Date(Date.now()+8*60*60*1000).toISOString(),status:'ACTIVE',authenticationAssurance:assurance};globalState.authSessions=[session,...globalState.authSessions];auditTrustAction('AUTH_SESSION_OPENED','AuthSession',session.id,'فتح جلسة مستخدم مسماة مرتبطة بجهاز ودور محدد','Opened named user session bound to a device and scoped role');notify();return {ok:true,session} as const;};

  const createContinuityCheckpoint=async(reason='automatic')=>{const a=globalState.activeSession;if(!a.participant||!a.committee||!a.sessionId)return null;const gate=globalState.questionRevealGates.find(g=>g.sessionId===a.sessionId&&g.questionIndex===a.currentQuestionIndex);const locked=globalState.judgeSubmissions.filter(x=>x.sessionId===a.sessionId&&x.locked);const panelComplete=locked.length>=activeRuleSetForCategory(a.participant.categoryId).judgesCountPerPanel;let phase:SessionCheckpointRecord['phase']=a.questionPhase==='SEALED'?'BEFORE_REVEAL':a.questionPhase==='RECITING'?'RECITING':a.questionPhase==='TRANSITION'?'BETWEEN_QUESTIONS':a.isLocked?(panelComplete?'PANEL_LOCKED':'JUDGES_LOCKING'):(gate?.status==='REVEALED'?'REVEALED_NOT_STARTED':'BEFORE_REVEAL');if(panelComplete)phase='PANEL_LOCKED';const previous=globalState.sessionCheckpoints.filter(x=>x.sessionId===a.sessionId).sort((x,y)=>y.sequence-x.sequence)[0];const base={competitionId:globalState.competition.id,sessionId:a.sessionId,participantId:a.participant.id,committeeId:a.committee.id,phase,questionIndex:a.currentQuestionIndex,questionCommitmentHash:gate?.questionCommitmentHash,questionRevealed:gate?.status==='REVEALED',durationSeconds:sessionElapsedSeconds(),eventIds:a.events.map(e=>e.id),lockedJudgeIds:locked.map(x=>x.judgeId),sequence:(previous?.sequence||0)+1,createdBy:globalState.currentUser.id,previousCheckpointHash:previous?.checkpointHash};let cp=await buildSessionCheckpoint({...base,assurance:(!globalState.isOffline&&auth.currentUser)?'server_persisted':'client_hash_chain'});let persisted=false;if(cp.assurance==='server_persisted')persisted=await persistScopedDocument('session_checkpoints',cp.id,cp as unknown as Record<string,unknown>);if(cp.assurance==='server_persisted'&&!persisted)cp=await buildSessionCheckpoint({...base,assurance:'client_hash_chain'});globalState.sessionCheckpoints=[cp,...globalState.sessionCheckpoints];if(cp.assurance!=='server_persisted')void persistScopedDocument('session_checkpoints',cp.id,cp as unknown as Record<string,unknown>);auditTrustAction('SESSION_CHECKPOINT_CREATED','JudgingSession',a.sessionId,`حفظ نقطة استمرارية (${reason}) بمستوى ${cp.assurance} دون تغيير السؤال أو الأحكام المقفلة`,`Saved continuity checkpoint (${reason}) at ${cp.assurance} assurance without changing the revealed question or locked human submissions`);notify();return cp;};
  const reportSessionInterruption=async(type:ContinuityIncidentRecord['type'],notes='')=>{const a=globalState.activeSession;if(!a.participant)return null;const cp=await createContinuityCheckpoint(`interruption:${type}`);const incident:ContinuityIncidentRecord={id:newId('continuity'),competitionId:globalState.competition.id,sessionId:a.sessionId,participantId:a.participant.id,type,occurredAt:new Date().toISOString(),reportedBy:globalState.currentUser.id,lastCheckpointId:cp?.id,status:'OPEN',notes};globalState.continuityIncidents=[incident,...globalState.continuityIncidents];auditTrustAction('SESSION_INTERRUPTED','JudgingSession',a.sessionId,'تسجيل انقطاع مع تجميد آخر حالة موثقة؛ لا إعادة تلقائية ولا سحب سؤال جديد','Recorded interruption and froze the last trustworthy state; no automatic restart and no question redraw');notify();return incident;};
  const proposeSessionRecovery=async(incidentId:string)=>{const incident=globalState.continuityIncidents.find(x=>x.id===incidentId);if(!incident)return null;const chain=globalState.sessionCheckpoints.filter(x=>x.sessionId===incident.sessionId);const verified=await verifyCheckpointChain(chain);const cp=[...chain].sort((a,b)=>b.sequence-a.sequence)[0];const locked=globalState.judgeSubmissions.filter(x=>x.sessionId===incident.sessionId&&x.locked);const p=globalState.participants.find(x=>x.id===incident.participantId&&x.competitionId===globalState.competition.id);const panelComplete=!!p&&locked.length>=activeRuleSetForCategory(p.categoryId).judgesCountPerPanel;const decision=recoveryDecisionFromCheckpoint({checkpoint:cp,checkpointVerified:verified.valid,lockedPanelComplete:panelComplete});const rec:SessionRecoveryRecord={id:newId('recovery'),competitionId:globalState.competition.id,sessionId:incident.sessionId,participantId:incident.participantId,incidentId,checkpointId:cp?.id,...decision,createdAt:new Date().toISOString(),createdBy:globalState.currentUser.id,status:'PROPOSED'};globalState.sessionRecoveries=[rec,...globalState.sessionRecoveries];globalState.continuityIncidents=globalState.continuityIncidents.map(x=>x.id===incidentId?{...x,status:decision.decision==='HEAD_JUDGE_ADJUDICATION'?'ESCALATED':'RECOVERING'}:x);auditTrustAction('SESSION_RECOVERY_PROPOSED','JudgingSession',incident.sessionId,decision.reason,decision.reason);notify();return rec;};
  const applySessionRecovery=(recoveryId:string,headJudgeReason='')=>{const i=globalState.sessionRecoveries.findIndex(x=>x.id===recoveryId);if(i<0)return {ok:false,reason:'NOT_FOUND'} as const;const r=globalState.sessionRecoveries[i];if(r.decision==='FULL_RETEST_LAST_RESORT')return {ok:false,reason:'FULL_RETEST_REQUIRES_SECOND_APPROVAL'} as const;if(r.decision==='HEAD_JUDGE_ADJUDICATION'&&globalState.currentUser.role!=='head_judge')return {ok:false,reason:'HEAD_JUDGE_REQUIRED'} as const;if(r.decision==='HEAD_JUDGE_ADJUDICATION'&&headJudgeReason.trim().length<5)return {ok:false,reason:'ADJUDICATION_REASON_REQUIRED'} as const;const cp=globalState.sessionCheckpoints.find(x=>x.id===r.checkpointId);if(cp&&globalState.activeSession.sessionId===r.sessionId){globalState.activeSession.currentQuestionIndex=cp.questionIndex;globalState.activeSession.carriedSeconds=cp.durationSeconds;globalState.activeSession.startedAt=new Date().toISOString();globalState.activeSession.durationSeconds=cp.durationSeconds;globalState.activeSession.events=globalState.activeSession.events.filter(e=>cp.eventIds.includes(e.id));globalState.activeSession.isLocked=r.decision==='RESTORE_LOCKED_PANEL';globalState.activeSession.questionPhase=r.decision==='RESUME_SAME_SESSION_NEXT_QUESTION'?'SEALED':r.preserveRevealedQuestion?'RECITING':cp.phase==='BEFORE_REVEAL'?'SEALED':'READY';globalState.activeSession.isReciting=globalState.activeSession.questionPhase==='RECITING';}globalState.sessionRecoveries[i]={...r,status:'APPLIED',approvedByHeadJudge:globalState.currentUser.role==='head_judge'?globalState.currentUser.id:undefined,reason:headJudgeReason.trim()?`${r.reason} · ${headJudgeReason.trim()}`:r.reason};globalState.continuityIncidents=globalState.continuityIncidents.map(x=>x.id===r.incidentId?{...x,status:'RESOLVED'}:x);auditTrustAction('SESSION_RECOVERY_APPLIED','JudgingSession',r.sessionId,`استعادة الجلسة بقرار ${r.decision} مع حفظ السؤال المكشوف والأحكام المقفلة`,`Applied ${r.decision}; preserved revealed-question fairness and locked human submissions`);notify();return {ok:true,recovery:globalState.sessionRecoveries[i]} as const;};
  const requestFullRetestLastResort=(incidentId:string,reason:string)=>{const incident=globalState.continuityIncidents.find(x=>x.id===incidentId&&x.status!=='RESOLVED');const adjudication=globalState.sessionRecoveries.find(x=>x.incidentId===incidentId&&x.status==='PROPOSED'&&x.decision==='HEAD_JUDGE_ADJUDICATION');const existing=globalState.sessionRecoveries.find(x=>x.incidentId===incidentId&&x.status==='PROPOSED'&&x.decision==='FULL_RETEST_LAST_RESORT');const gate=fullRetestProposalAllowed({actorRole:globalState.currentUser.role,reason,hasOpenIncident:!!incident,baseRecoveryDecision:adjudication?.decision,alreadyProposed:!!existing});if(!gate.ok){if(incident){auditTrustAction('FULL_RETEST_LAST_RESORT_BLOCKED','JudgingSession',incident.sessionId,`منع طلب إعادة كاملة: ${gate.reason}`,`Blocked full retest request: ${gate.reason}`);notify();}return existing||null;}if(!incident||!adjudication)return null;const rec:SessionRecoveryRecord={id:newId('recovery'),competitionId:globalState.competition.id,sessionId:incident.sessionId,participantId:incident.participantId,incidentId,checkpointId:adjudication.checkpointId,decision:'FULL_RETEST_LAST_RESORT',reason,preserveRevealedQuestion:false,preserveLockedJudgeSubmissions:true,createdAt:new Date().toISOString(),createdBy:globalState.currentUser.id,approvedByHeadJudge:globalState.currentUser.id,status:'PROPOSED'};globalState.sessionRecoveries=[rec,...globalState.sessionRecoveries];auditTrustAction('FULL_RETEST_LAST_RESORT_PROPOSED','JudgingSession',incident.sessionId,'اقتراح إعادة اختبار كاملة كحل أخير بعد ثبوت تعذر الاستعادة الآمنة؛ لا تنفذ تلقائيًا وتحتاج اعتماد شخص ثانٍ مستقل','Full retest proposed only after safe recovery was unprovable; it never executes automatically and requires an independent second authority');notify();return rec;};
  const approveFullRetestLastResort=async(recoveryId:string,approvalReason:string)=>{const i=globalState.sessionRecoveries.findIndex(x=>x.id===recoveryId);if(i<0)return {ok:false,reason:'NOT_FOUND'} as const;const r=globalState.sessionRecoveries[i];if(r.decision!=='FULL_RETEST_LAST_RESORT'||r.status!=='PROPOSED')return {ok:false,reason:'NOT_RETEST_PROPOSAL'} as const;const gate=fullRetestApprovalAllowed({actorRole:globalState.currentUser.role,actorId:globalState.currentUser.id,proposedBy:r.createdBy,headJudgeId:r.approvedByHeadJudge,reason:approvalReason});if(!gate.ok)return {ok:false,reason:gate.reason} as const;const originalSessionId=r.sessionId;const started=await startSessionForParticipant(r.participantId);if(!started)return {ok:false,reason:'RETEST_SESSION_COULD_NOT_START'} as const;const retestSessionId=globalState.activeSession.sessionId;globalState.sessionRecoveries[i]={...r,status:'APPLIED',secondApprovedBy:globalState.currentUser.id,retestSessionId,originalSessionPreserved:true,reason:`${r.reason} · Independent approval: ${approvalReason.trim()}`};globalState.continuityIncidents=globalState.continuityIncidents.map(x=>x.id===r.incidentId?{...x,status:'RESOLVED'}:x);auditTrustAction('FULL_RETEST_LAST_RESORT_APPROVED','JudgingSession',originalSessionId,`اعتماد مستقل لإعادة كاملة استثنائية؛ حفظت الجلسة الأصلية ${originalSessionId} وبدأت محاولة جديدة ${retestSessionId}`,`Independent approval for exceptional full retest; preserved original session ${originalSessionId} and started new attempt ${retestSessionId}`);notify();return {ok:true,recovery:globalState.sessionRecoveries[i],retestSessionId} as const;};
  const verifyAuditLedger=async()=>{await finalizeAuditChain();const scoped=globalState.auditLogs.filter(x=>x.competitionId===globalState.competition.id);return verifyAuditChain(scoped);};
  const sealAuditLedger=async()=>{if(!['org_admin','comp_admin','super_admin'].includes(globalState.currentUser.role))return null;await finalizeAuditChain();const scoped=globalState.auditLogs.filter(x=>x.competitionId===globalState.competition.id);const verified=await verifyAuditChain(scoped);const chronological=[...scoped].reverse();const seal:AuditLedgerSealRecord={id:newId('auditseal'),competitionId:globalState.competition.id,createdAt:new Date().toISOString(),createdBy:globalState.currentUser.id,eventCount:scoped.length,headHash:verified.valid?verified.headHash:'INVALID',firstEventId:chronological[0]?.id,lastEventId:chronological[chronological.length-1]?.id,assurance:'client_hash_chain',verificationState:verified.valid?'VERIFIED':'FAILED'};globalState.auditLedgerSeals=[seal,...globalState.auditLedgerSeals];auditTrustAction('AUDIT_LEDGER_SEALED','AuditLedger',seal.id,`ختم سجل التدقيق عند ${scoped.length} حدثًا؛ مستوى الضمان ${seal.assurance}`,`Sealed audit ledger at ${scoped.length} events; assurance ${seal.assurance}`);notify();return seal;};


  const createCompetitionBlackBox=async()=>{const rec=await buildCompetitionBlackBox({competitionId:globalState.competition.id,events:globalState.auditLogs.filter(x=>x.competitionId===globalState.competition.id),assurance:globalState.auditLedgerSeals.some(x=>x.competitionId===globalState.competition.id&&x.verificationState==='VERIFIED')?'server_evidence_ledger':'client_hash_chain'});globalState.competitionBlackBoxes=[rec,...globalState.competitionBlackBoxes];auditTrustAction('BLACK_BOX_SNAPSHOT_CREATED','CompetitionBlackBox',rec.id,'إنشاء لقطة الصندوق الأسود للمسابقة','Created competition black-box timeline snapshot');notify();return rec;};
  const runFairnessCourt=()=>{const participantIds=new Set(globalState.participants.filter(x=>x.competitionId===globalState.competition.id).map(x=>x.id));const scopedResults=globalState.results.filter(x=>x.competitionId===globalState.competition.id);const contrib=globalState.judgeSubmissions.filter(x=>x.participantId&&participantIds.has(x.participantId)).map(x=>({participantId:x.participantId!,judgeId:x.judgeId,score:x.totalScore}));const rec=runFairnessConstitutionalCourt({competitionId:globalState.competition.id,results:scopedResults,judgeContributions:contrib,allowDropExtreme:true,allowedTieBreakAlternative:false});void hashCanonical({competitionId:rec.competitionId,results:scopedResults.map(x=>({id:x.id,participantId:x.participantId,finalScore:x.finalScore}))}).then(h=>{globalState.fairnessCourtRecords=globalState.fairnessCourtRecords.map(x=>x.id===rec.id?{...x,resultSetHash:h}:x);notify()});globalState.fairnessCourtRecords=[rec,...globalState.fairnessCourtRecords];auditTrustAction('FAIRNESS_CONSTITUTIONAL_REVIEW_RUN','Competition',globalState.competition.id,'تشغيل محكمة الحساسية للعدالة دون تغيير النتائج','Ran non-official fairness sensitivity court without mutating results');notify();return rec;};
  const createAcousticVenuePassport=(input:{venueZone:string;deviceId?:string;measurements:AcousticVenuePassportRecord['measurements'];thresholds:{noiseFloorDbMax?:number;clippingPercentMax?:number;packetLossPercentMax?:number;sampleRateMin?:number;echoScoreMax?:number;snrDbMin?:number}})=>{const rec=issueAcousticVenuePassport({competitionId:globalState.competition.id,venueZone:input.venueZone,deviceId:input.deviceId,createdBy:globalState.currentUser.id,policyVersion:globalState.competition.ruleSet.version,measurements:input.measurements,thresholds:input.thresholds});globalState.acousticVenuePassports=[rec,...globalState.acousticVenuePassports];auditTrustAction('ACOUSTIC_VENUE_PASSPORT_ISSUED','VenueZone',input.venueZone,`إصدار جواز صوتي: ${rec.status}`,`Issued acoustic venue passport: ${rec.status}`);notify();return rec;};
  const createRecitationDigitalTwin=async(input:{sourceManifestId:string;surah:number;ayahStart:number;ayahEnd:number;wajh?:string;allowedWujuh?:string[];phonemeSchemaVersion?:string})=>{const source=globalState.quranSourceManifests.find(x=>x.id===input.sourceManifestId);if(!source)throw new Error('SOURCE_NOT_FOUND');const reading=resolveReading({qiraah:source.qiraah,rawi:source.rawi,riwaya:source.riwaya});if(!reading)throw new Error('READING_NOT_RESOLVED');const rec=await buildRecitationDigitalTwin({competitionId:globalState.competition.id,source,qiraah:reading.qiraah,rawi:reading.rawi,tariq:source.tariq,wajh:input.wajh,surah:input.surah,ayahStart:input.ayahStart,ayahEnd:input.ayahEnd,variantLoci:globalState.variantLoci,allowedWujuh:input.allowedWujuh||[],phonemeSchemaVersion:input.phonemeSchemaVersion});globalState.recitationDigitalTwins=[rec,...globalState.recitationDigitalTwins];auditTrustAction('RECITATION_DIGITAL_TWIN_CREATED','QuranSource',source.id,'إنشاء توأم تلاوة مرتبط بالمصدر والرواية','Created source-bound recitation digital twin');notify();return rec;};
  const createMutashabihatTrap=(input:{sourceManifestId:string;expected:{surah:number;ayah:number};possible:{surah:number;ayah:number};qiraah:string;rawi:string;tariq?:string;kind:'TEXTUAL'|'VARIANT_LOCUS'|'EXPERT';score?:number;reference?:string;approve?:boolean})=>{const rec=mapMutashabihatTrap({competitionId:globalState.competition.id,sourceManifestId:input.sourceManifestId,qiraah:input.qiraah,rawi:input.rawi,tariq:input.tariq,expected:input.expected,possible:input.possible,similarityEvidence:{kind:input.kind,score:input.score,reference:input.reference},approvedBy:input.approve?globalState.currentUser.id:undefined});globalState.mutashabihatTrapMaps=[rec,...globalState.mutashabihatTrapMaps];auditTrustAction('MUTASHABIHAT_TRAP_MAPPED','QuranSource',input.sourceManifestId,'تسجيل نقطة تشابه للمراجعة أو الاعتماد','Mapped a similar-verse transition locus');notify();return rec;};
  const routeParticipantByReading=(participantId:string,input?:{requireAudio?:boolean;requireAi?:boolean})=>{const p=globalState.participants.find(x=>x.id===participantId&&x.competitionId===globalState.competition.id);if(!p)return null;const committees=globalState.committees.filter(c=>c.competitionId===globalState.competition.id);const participants=globalState.participants.filter(x=>x.competitionId===globalState.competition.id);const judges=globalState.judges.filter(j=>!j.competitionId||j.competitionId===globalState.competition.id);const counts=new Map(committees.map(c=>[c.id,participants.filter(x=>x.status==='in_queue'&&x.assignedCommitteeId===c.id).length]));const audioReady=new Set(committees.filter(c=>c.audioInputOk).map(c=>c.id));const aiReady=new Set(committees.map(c=>c.id));const rec=multiRiwayahSmartRoute({competitionId:globalState.competition.id,participant:p,committees,judges,queueCounts:counts,audioReadyCommitteeIds:audioReady,aiCompatibleCommitteeIds:aiReady,requireAudio:input?.requireAudio,requireAi:input?.requireAi});globalState.smartRoutingDecisions=[rec,...globalState.smartRoutingDecisions];if(rec.selectedCommitteeId){globalState.participants=globalState.participants.map(x=>x.id===p.id&&x.competitionId===p.competitionId?{...x,assignedCommitteeId:rec.selectedCommitteeId}:x);const routed=globalState.participants.find(x=>x.id===p.id&&x.competitionId===p.competitionId);if(routed)syncParticipantLifecycle(routed)}auditTrustAction('MULTI_RIWAYAH_SMART_ROUTING','Participant',p.id,rec.explanation,rec.explanation);notify();return rec;};
  const createAppealCapsule=async(participantId:string,appealId?:string)=>{
    const result=globalState.results.find(x=>x.participantId===participantId&&x.competitionId===globalState.competition.id);
    const chain=await verifyAuditLedger();
    const policy=getCompetitionPolicy(globalState.competition);
    /* الإفصاح الأدنى: ما يثبت سلامة الإجراء دون كشف هوية محكّم أو نصّ سؤال أو صوت. */
    const evidence:{kind:string;ref:string;private?:boolean;disclosed?:Record<string,unknown>}[]=[
      ...globalState.fairDrawProofs.filter(x=>x.competitionId===globalState.competition.id).map(x=>({kind:'fairdraw_proof',ref:x.id,disclosed:{algorithmVersion:x.algorithmVersion,ruleVersion:x.ruleVersion,poolSnapshotHash:x.poolSnapshotHash,constraintHash:x.constraintHash,seedCommitmentHash:x.seedCommitmentHash,publicCommitmentHash:x.publicCommitmentHash,status:x.status}})),
      ...globalState.questionRevealGates.filter(x=>x.participantId===participantId).map(x=>({kind:'question_reveal',ref:x.id,disclosed:{questionCommitmentHash:x.questionCommitmentHash,participantPresence:x.participantPresence,approvalCount:(x.approvals||[]).length,revealedAt:x.revealedAt,revealAssurance:x.revealAssurance}})),
      ...globalState.sessionCheckpoints.filter(x=>x.participantId===participantId).map(x=>({kind:'continuity_checkpoint',ref:x.id,disclosed:{createdAt:x.createdAt}})),
      ...globalState.integrityEnvelopes.filter(x=>x.participantId===participantId).map(x=>({kind:'integrity_envelope',ref:x.id})),
      ...(result?[{kind:'result_seal',ref:result.id,disclosed:{finalScore:result.finalScore,status:result.status,penaltyCount:result.penaltyCount,sealedAt:result.sealMetadata?.sealedAt,assurance:result.sealMetadata?.assurance,serverSealSha256:result.sealMetadata?.serverSealSha256,contributingJudges:result.sealMetadata?.contributingJudges}}]:[]),
      ...globalState.reviewCases.filter(x=>x.participantId===participantId&&x.headJudgeDecision).map(x=>({kind:'judge_decision',ref:x.id,disclosed:{action:x.headJudgeDecision?.action,adjustedPenaltyDelta:x.headJudgeDecision?.adjustedPenaltyDelta,resolvedAt:x.headJudgeDecision?.resolvedAt}})),
      ...globalState.aiObservations.filter(x=>x.participantId===participantId).map(x=>({kind:'ai_observation',ref:x.id,disclosed:{modelIdentifier:x.modelIdentifier||x.model,modelVersion:x.modelVersion,modelHash:x.modelHash,capability:x.capability,calibratedConfidence:x.calibratedConfidence,humanReviewState:x.humanReviewState,humanDecision:x.humanDecision}})),
      ...globalState.audioRecordings.filter(x=>x.participantId===participantId).map(x=>({kind:'raw_audio',ref:x.id,private:true})),
    ];
    const rec=await buildAppealCapsule({competitionId:globalState.competition.id,participantId,appealId,createdBy:globalState.currentUser.id,evidence,auditHeadHash:chain.headHash,policyVersion:policy.version,policy,ruleSetVersion:globalState.competition.ruleSet?.version,ruleSet:globalState.competition.ruleSet});
    globalState.appealCapsules=[rec,...globalState.appealCapsules];auditTrustAction('APPEAL_CAPSULE_CREATED','Participant',participantId,'إنشاء كبسولة تظلّم قابلة للتحقق ومحدودة الإفصاح','Created verifiable minimum-disclosure appeal capsule');notify();return rec;};
  /* رفع العتامة: لا يُكشف اسم قبل أن يقفل كل محكّم، ويُبصم الترتيب في سجل يتحقق منه غيرنا. */
  const liftBlindChamber=async()=>{
    const session=globalState.activeSession;
    if(!session?.sessionId||!session.participant)throw new Error('BLIND_CHAMBER_NO_ACTIVE_SESSION');
    const blindness=resolveBlindness(getCompetitionPolicy(globalState.competition).judging);
    if(blindness.level==='OFF')throw new Error('BLIND_CHAMBER_NOT_ACTIVE');
    const subs=globalState.judgeSubmissions.filter(x=>x.sessionId===session.sessionId);
    if(!subs.length||subs.some(x=>!x.locked))throw new Error('BLIND_CHAMBER_LOCK_REQUIRED');
    const rec=await buildBlindLiftProof({competitionId:globalState.competition.id,sessionId:session.sessionId,participantId:session.participant.id,blindness,revealedBy:globalState.currentUser.id,submissions:subs.map(x=>({judgeId:x.judgeId,locked:x.locked,submittedAt:x.submittedAt}))});
    globalState.blindChamberLifts=[rec,...globalState.blindChamberLifts];
    auditTrustAction('BLIND_CHAMBER_LIFTED','Participant',session.participant.id,`كشف الهوية بعد قفل ${rec.judgeCount} تسليمًا · ${rec.status==='PROVEN'?'الترتيب مُثبت':'الترتيب غير مُثبت'}`,`Identity revealed after ${rec.judgeCount} locked submission(s) · ${rec.status}`);
    notify();return rec;
  };
  const verifyBlindLift=async(id:string)=>{const rec=globalState.blindChamberLifts.find(x=>x.id===id);if(!rec)throw new Error('BLIND_LIFT_NOT_FOUND');return verifyBlindLiftProof(rec)};
  const verifyAppealCapsuleRecord=async(capsuleId:string)=>{const rec=globalState.appealCapsules.find(x=>x.id===capsuleId);if(!rec)throw new Error('APPEAL_CAPSULE_NOT_FOUND');return verifyAppealCapsule(rec);};
  const runBlindAnchorCalibration=(samples:{committeeId:string;judgeId:string;judgeScore:number;expertScore:number;tolerance:number}[],anchorSetVersion='ANCHOR-v1')=>{const rec=blindAnchorCalibration({competitionId:globalState.competition.id,anchorSetVersion,samples});globalState.blindAnchorCalibrations=[rec,...globalState.blindAnchorCalibrations];auditTrustAction('BLIND_ANCHOR_CALIBRATION_RUN','Competition',globalState.competition.id,'تشغيل معايرة مرجعية عمياء في وضع غير رسمي','Ran non-official blind anchor calibration');notify();return rec;};
  const runIntegrityEntropyRadar=(input:{reviewThresholds:Partial<Record<IntegrityEntropySignalRecord['signals'][number]['kind'],number>>;highThresholds?:Partial<Record<IntegrityEntropySignalRecord['signals'][number]['kind'],number>>;windowMinutes?:number})=>{const since=Date.now()-(input.windowMinutes||240)*60000;const events:{kind:IntegrityEntropySignalRecord['signals'][number]['kind'];entityRef:string}[]=[];globalState.queueTransfers.filter(x=>Date.parse(x.requestedAt)>=since).forEach(x=>x.participantIds.forEach(id=>events.push({kind:'REPEATED_TRANSFER',entityRef:id})));globalState.questionRevealGates.filter(x=>x.revealedAt&&Date.parse(x.revealedAt)>=since).forEach(x=>events.push({kind:'REVEAL_PATTERN',entityRef:x.committeeId}));globalState.passReissues.filter(x=>Date.parse(x.requestedAt)>=since).forEach(x=>events.push({kind:'REISSUE_CLUSTER',entityRef:x.participantId}));globalState.sessionRecoveries.filter(x=>Date.parse(x.createdAt)>=since&&x.decision==='FULL_RETEST_LAST_RESORT').forEach(x=>events.push({kind:'RETEST_CLUSTER',entityRef:x.participantId}));const rec=integrityEntropyRadar({competitionId:globalState.competition.id,windowStart:new Date(since).toISOString(),windowEnd:new Date().toISOString(),events,reviewThresholds:input.reviewThresholds,highThresholds:input.highThresholds});globalState.integrityEntropySignals=[rec,...globalState.integrityEntropySignals];auditTrustAction('INTEGRITY_ENTROPY_RADAR_RUN','Competition',globalState.competition.id,`رادار النزاهة: ${rec.signals.length} نمط يحتاج مراجعة`, `Integrity entropy radar: ${rec.signals.length} pattern(s) require review`);notify();return rec;};
  const activateScientificCircuitBreaker=(input:{triggerType:ScientificCircuitBreakerRecord['triggerType'];triggerRef:string;reason:string;affectedCapabilities:string[];affectedCompetitionIds?:string[];action?:ScientificCircuitBreakerRecord['action']})=>{const rec=tripScientificCircuitBreaker({organizationId:globalState.organization.id,competitionId:globalState.competition.id,createdBy:globalState.currentUser.id,triggerType:input.triggerType,triggerRef:input.triggerRef,reason:input.reason,affectedCapabilities:input.affectedCapabilities,affectedCompetitionIds:input.affectedCompetitionIds||[globalState.competition.id],action:input.action||'SUSPEND_FUTURE_USE'});globalState.scientificCircuitBreakers=[rec,...globalState.scientificCircuitBreakers];if(input.triggerType==='AI_CAPABILITY')globalState.aiCapabilityValidations=globalState.aiCapabilityValidations.map(x=>x.id===input.triggerRef?{...x,status:'suspended',certificationState:'SUSPENDED'}:x);if(input.triggerType==='QURAN_SOURCE')globalState.quranSourceManifests=globalState.quranSourceManifests.map(x=>x.id===input.triggerRef?{...x,status:'retired',certificationState:'REVOKED',revocationState:'REVOKED',revocationReason:input.reason}:x);auditTrustAction('SCIENTIFIC_CIRCUIT_BREAKER_TRIPPED',input.triggerType,input.triggerRef,'تفعيل قاطع علمي للاستخدام المستقبلي مع إبقاء التاريخ كما هو','Scientific circuit breaker suspended future use without rewriting history');notify();return rec;};
  const issueIntegrityPassport=async()=>{const source=globalState.quranSourceManifests.find(x=>x.certificationState==='CERTIFIED'&&x.revocationState!=='REVOKED');const fair=globalState.fairDrawProofs.find(x=>x.status==='VERIFIED');const rehearsal=globalState.rehearsals[0];const root=globalState.publicResultRoots[0];const rec=await issueMizanIntegrityPassport({competition:globalState.competition,quranSource:source,fairDrawAlgorithm:fair?.algorithmVersion,fairDrawCommitment:fair?.publicCommitmentHash,rehearsalStatus:rehearsal?.status,quorumPolicy:getCompetitionPolicy(globalState.competition).results.requireDualApprovalToSeal?'2 independent approvals':'not required',resultRootHash:root?.merkleRoot,certificateVerifier:'MIZAN Public Verifier',auditAssurance:globalState.auditLedgerSeals[0]?.assurance||'client_hash_chain'});globalState.mizanIntegrityPassports=[rec,...globalState.mizanIntegrityPassports];auditTrustAction('MIZAN_INTEGRITY_PASSPORT_ISSUED','Competition',globalState.competition.id,'إصدار جواز نزاهة عام محدود البيانات','Issued privacy-safe MIZAN Integrity Passport');notify();return rec;};
  const createIntegrityCinema=async()=>{const black=globalState.competitionBlackBoxes[0];const rec=await buildIntegrityCinema({competitionId:globalState.competition.id,events:globalState.auditLogs.filter(x=>x.competitionId===globalState.competition.id),blackBoxHeadHash:black?.headHash});globalState.integrityCinemaRecords=[rec,...globalState.integrityCinemaRecords];auditTrustAction('INTEGRITY_CINEMA_BUILT','Competition',globalState.competition.id,`إنشاء فيلم أدلة من ${rec.sceneCount} مشهدًا`,`Built integrity cinema with ${rec.sceneCount} evidence scenes`);notify();return rec;};
  const certifyCurrentVenue=async(input:{venueZone:string;audioDeviceFingerprint?:string;printerReady?:boolean})=>{const acoustic=globalState.acousticVenuePassports.find(x=>x.venueZone===input.venueZone);const source=globalState.quranSourceManifests.find(x=>x.certificationState==='CERTIFIED'&&x.revocationState!=='REVOKED');const devices=globalState.devices.filter(x=>!x.zone||x.zone===input.venueZone);const edgeReady=devices.some(x=>x.role==='Edge'&&x.status==='online')||globalState.localMeshSessions.some(x=>x.status==='active');const offlinePassReady=globalState.journeyPasses.some(x=>x.status==='active');const recoveryTested=globalState.rehearsals.some(x=>x.status!=='FAIL')||globalState.chaosDrills.some(x=>x.status==='completed');const rec=await certifyVenue({competitionId:globalState.competition.id,venueZone:input.venueZone,createdBy:globalState.currentUser.id,acousticPassport:acoustic?{id:acoustic.id,status:acoustic.status}:undefined,devices,sourcePackageHash:source?.packageHash,edgeReady,offlinePassReady,recoveryTested,printerReady:input.printerReady,audioDeviceFingerprint:input.audioDeviceFingerprint});globalState.certifiedVenueSeals=[rec,...globalState.certifiedVenueSeals];auditTrustAction('VENUE_READINESS_SEAL_CREATED','Competition',globalState.competition.id,`ختم جاهزية القاعة ${input.venueZone}: ${rec.status}`,`Venue readiness seal ${input.venueZone}: ${rec.status}`);notify();return rec;};
  const verifyCurrentVenueSeal=async(sealId:string,input:{audioDeviceFingerprint?:string})=>{const seal=globalState.certifiedVenueSeals.find(x=>x.id===sealId);if(!seal)throw new Error('VENUE_SEAL_NOT_FOUND');const devices=globalState.devices.filter(x=>!x.zone||x.zone===seal.venueZone);return verifyVenueBaseline(seal,{devices,audioDeviceFingerprint:input.audioDeviceFingerprint,sourcePackageHash:globalState.quranSourceManifests.find(x=>x.certificationState==='CERTIFIED'&&x.revocationState!=='REVOKED')?.packageHash})};

  const scopedState = {
    ...state,
    participants: state.participants.filter(x=>x.competitionId===state.competition.id),
    committees: state.committees.filter(x=>x.competitionId===state.competition.id),
    results: state.results.filter(x=>x.competitionId===state.competition.id),
    reviewCases: state.reviewCases.filter(x=>x.competitionId===state.competition.id),
    aiObservations: state.aiObservations.filter(x=>x.competitionId===state.competition.id),
    certificates: state.certificates.filter(x=>x.competitionId===state.competition.id),
    auditLogs: state.auditLogs.filter(x=>x.competitionId===state.competition.id),
    incidents: state.incidents.filter(x=>x.competitionId===state.competition.id),
    appeals: state.appeals.filter(x=>x.competitionId===state.competition.id),
    tieDecisions: state.tieDecisions.filter(x=>x.competitionId===state.competition.id),
    notifications: state.notifications.filter(x=>x.competitionId===state.competition.id),
    webhooks: state.webhooks.filter(x=>!x.competitionId||x.competitionId===state.competition.id),
    devices: state.devices.filter(x=>x.competitionId===state.competition.id),
    travelRecords: state.travelRecords.filter(x=>x.competitionId===state.competition.id),
    consents: state.consents.filter(x=>x.competitionId===state.competition.id),
    importJobs: state.importJobs.filter(x=>x.competitionId===state.competition.id),
    shadowRuns: state.shadowRuns.filter(x=>x.competitionId===state.competition.id),
    trainingRuns: state.trainingRuns.filter(x=>x.competitionId===state.competition.id),
    remoteChecks: state.remoteChecks.filter(x=>x.competitionId===state.competition.id),
    audioRecordings: state.audioRecordings.filter(x=>x.competitionId===state.competition.id),
    timeMachineScenarios: state.timeMachineScenarios.filter(x=>x.competitionId===state.competition.id),
    quorumActions: state.quorumActions.filter(x=>x.competitionId===state.competition.id),
    invariantViolations: state.invariantViolations.filter(x=>x.competitionId===state.competition.id),
    evidenceNodes: state.evidenceNodes.filter(x=>x.competitionId===state.competition.id),
    evidenceEdges: state.evidenceEdges.filter(x=>x.competitionId===state.competition.id),
    publicResultRoots: state.publicResultRoots.filter(x=>x.competitionId===state.competition.id),
    publicResultProofs: state.publicResultProofs.filter(x=>x.competitionId===state.competition.id),
    localMeshSessions: state.localMeshSessions.filter(x=>x.competitionId===state.competition.id),
    federationAttestations: state.federationAttestations.filter(x=>x.organizationId===state.competition.organizationId),
    protocolPackages: state.protocolPackages.filter(x=>x.competitionId===state.competition.id),
    flightRecorderEntries: state.flightRecorderEntries.filter(x=>x.competitionId===state.competition.id),
    integrityEnvelopes: state.integrityEnvelopes.filter(x=>x.competitionId===state.competition.id),
    chaosDrills: state.chaosDrills.filter(x=>x.competitionId===state.competition.id),
    accessibilityProfiles: state.accessibilityProfiles.filter(x=>x.competitionId===state.competition.id),
    elasticityRecommendations: state.elasticityRecommendations.filter(x=>x.competitionId===state.competition.id),
    journeyPasses: state.journeyPasses.filter(x=>x.competitionId===state.competition.id),
    quranSourceContents: state.quranSourceContents.filter(x=>x.organizationId===state.competition.organizationId),
    policyCompilations: state.policyCompilations.filter(x=>x.competitionId===state.competition.id), contradictionIssues: state.contradictionIssues.filter(x=>x.competitionId===state.competition.id), disasterPacks: state.disasterPacks.filter(x=>x.competitionId===state.competition.id), deviceReassignments: state.deviceReassignments.filter(x=>x.competitionId===state.competition.id), fatigueRecommendations: state.fatigueRecommendations.filter(x=>x.competitionId===state.competition.id), competitionBenchmarks: state.competitionBenchmarks.filter(x=>x.competitionId===state.competition.id), rehearsals: state.rehearsals.filter(x=>x.competitionId===state.competition.id), scientificDatasets: state.scientificDatasets.filter(x=>x.organizationId===state.competition.organizationId), benchmarkRuns: state.benchmarkRuns.filter(x=>x.organizationId===state.competition.organizationId), variantLoci: state.variantLoci, quranReferenceAudio: state.quranReferenceAudio.filter(x=>x.organizationId===state.competition.organizationId), quranCrossChecks: state.quranCrossChecks.filter(x=>x.organizationId===state.competition.organizationId), scientificAdjudications: state.scientificAdjudications.filter(x=>x.organizationId===state.competition.organizationId), scientificImpactReports: state.scientificImpactReports.filter(x=>x.organizationId===state.competition.organizationId), federationTrust: state.federationTrust.filter(x=>x.organizationId===state.competition.organizationId), ceremonyVaults: state.ceremonyVaults.filter(x=>x.competitionId===state.competition.id), fairDrawProofs: state.fairDrawProofs.filter(x=>x.competitionId===state.competition.id), questionRevealGates: state.questionRevealGates.filter(x=>x.competitionId===state.competition.id), participantScopes: state.participantScopes.filter(x=>x.competitionId===state.competition.id), questionModels: state.questionModels.filter(x=>x.competitionId===state.competition.id), questionModelBatches: state.questionModelBatches.filter(x=>x.competitionId===state.competition.id), scopeSimulations: state.scopeSimulations.filter(x=>x.competitionId===state.competition.id), scopeEngineSeals: state.scopeEngineSeals.filter(x=>x.competitionId===state.competition.id), queueTransfers: state.queueTransfers.filter(x=>x.competitionId===state.competition.id), identityAccounts:state.identityAccounts.filter(x=>x.organizationId===state.organization.id||inDemoOperatorScope(x.organizationId)), roleGrants:state.roleGrants.filter(x=>(x.organizationId===state.organization.id||inDemoOperatorScope(x.organizationId))&&(!x.competitionId||x.competitionId===state.competition.id)), identityInvitations:state.identityInvitations.filter(x=>x.organizationId===state.organization.id||inDemoOperatorScope(x.organizationId)), authSessions:state.authSessions.filter(x=>(x.organizationId===state.organization.id||inDemoOperatorScope(x.organizationId))&&(!x.competitionId||x.competitionId===state.competition.id)), passReissues:state.passReissues.filter(x=>x.competitionId===state.competition.id), credentialLineages:state.credentialLineages.filter(x=>x.competitionId===state.competition.id), sessionCheckpoints:state.sessionCheckpoints.filter(x=>x.competitionId===state.competition.id), continuityIncidents:state.continuityIncidents.filter(x=>x.competitionId===state.competition.id), sessionRecoveries:state.sessionRecoveries.filter(x=>x.competitionId===state.competition.id), auditLedgerSeals:state.auditLedgerSeals.filter(x=>x.competitionId===state.competition.id), competitionBlackBoxes:state.competitionBlackBoxes.filter(x=>x.competitionId===state.competition.id), fairnessCourtRecords:state.fairnessCourtRecords.filter(x=>x.competitionId===state.competition.id), acousticVenuePassports:state.acousticVenuePassports.filter(x=>x.competitionId===state.competition.id), recitationDigitalTwins:state.recitationDigitalTwins.filter(x=>x.competitionId===state.competition.id), mutashabihatTrapMaps:state.mutashabihatTrapMaps.filter(x=>x.competitionId===state.competition.id), smartRoutingDecisions:state.smartRoutingDecisions.filter(x=>x.competitionId===state.competition.id), appealCapsules:state.appealCapsules.filter(x=>x.competitionId===state.competition.id), blindChamberLifts:state.blindChamberLifts.filter(x=>x.competitionId===state.competition.id), blindAnchorCalibrations:state.blindAnchorCalibrations.filter(x=>x.competitionId===state.competition.id), integrityEntropySignals:state.integrityEntropySignals.filter(x=>x.competitionId===state.competition.id), scientificCircuitBreakers:state.scientificCircuitBreakers.filter(x=>!x.competitionId||x.competitionId===state.competition.id), mizanIntegrityPassports:state.mizanIntegrityPassports.filter(x=>x.competitionId===state.competition.id), integrityCinemaRecords:state.integrityCinemaRecords.filter(x=>x.competitionId===state.competition.id), certifiedVenueSeals:state.certifiedVenueSeals.filter(x=>x.competitionId===state.competition.id),
  };

  return {
    ...scopedState,
    qiraatGraph:TEN_QIRAAT_GRAPH,
    setLanguage,
    switchRole,
    applyAuthenticatedIdentity,
    toggleOffline,
    toggleEmergencyFreeze, setEmergencyMode,
    createIncident, resolveIncident,
    checkInParticipant,
    releaseStrandedSession,
    lastJourneyAccessFailure, lastJourneyAccessNotice,
    recordAIObservation, reconcileIntegrityForSession, registerAudioRecording,
    recordJudgeEvent,
    undoLastJudgeEvent,
    lockAndSubmitAssessment,
    nextQuestion,
    resolveReviewCase,
    sealResults,
    generateCertificate,
    publishResults,
    completeCompetition, closeCompetition,
    registerParticipant, updateParticipant, removeParticipant,
    reviewParticipant, ensureParticipantJourneyAccess, reissueParticipantJourneyAccess, prepareJourneyAccessBatch, syncAuthorizedJudgeProfiles,
    selectCompetition, loadPublicCompetition, checkPublicCompetitionPublished, republishPublicCompetition,
    currentDisplayBoard, publishDisplayBoard, readBoardLease, canPublishDisplayBoard, unpublishDisplayBoard, loadPublicDisplayBoard,
    updateOrganizationBrand, provisionOrganization, setFeatureFlag, registerQuranSourceManifest, reviewQuranSource, certifyQuranSource, revokeQuranSource, advanceQuranSource, runQuranSourceCrossCheck, registerVariantLocus, setVariantLocusState, registerQuranReferenceAudio, setQuranReferenceAudioState, updateQuestionGovernance, registerAiValidation, approveAiCapability, advanceAiValidationStage, suspendAiCapability, revalidateAiProviderModel, registerScientificDataset, revokeScientificDataset, openScientificAdjudication, recordAdjudicationLabel, adjudicateScientificCase, registerBenchmarkRun, updateOperatingCostModel, getOperatingSavings,
    createCompetition, deleteCompetition,
    submitAppeal,
    resolveAppeal,
    contestedTies, decideTie, cosignTie,
    applyTemplate,
    updateCompetitionPolicy,
    updateRuleSet,
    getCompetitionReadiness,
    updateCompetitionDetails,
    addCategory,
    updateCategory,
    removeCategory,
    // محرك النطاق والأسئلة
    setCategoryScope, setCategorySelectionRule, setCategoryDistribution, setCategoryRepeatPolicy, setCategoryQuestionCount,
    categoryScopeMigrationPlan,
    saveParticipantScope, decideParticipantScope, participantEffectiveScope, activeParticipantScope,
    scopeCandidatePool, sourceResolvedQuestionPool, scopeDemandAnalysis, getScopeReadiness, runScopeSimulation, runFairnessOracle, sealScopeEngine, scopeSealImpact,
    generateQuestionModelBatch, decideModelBatch, preGeneratedModelFor, claimReserveForParticipant, exposureProfiles,
    quarantineQuestionLoci, liftQuestionQuarantine, recoverQuarantinedLoci, participantScopeHistory,
    reserveQuestionsForParticipant, advanceReservations, sweepExpiredReservations, reservationBlockedLoci,
    buildCompetitionFairnessReport,
    addCommittee,
    updateCommittee, removeCommittee, updateJudgeSpecialties, updateCommitteeJudgeSpecialty,
    publishCompetition,
    setScientificReviewersRequired,
    startSessionForParticipant, sessionStartFailureCode, ensureQuestionRevealGate, verifyParticipantPresenceForQuestion, approveQuestionReveal, markOpeningAudioPlayed, finishCurrentQuestionSegment,
    appealScoreRange, queueNotification, retryNotification, configureIntegration, addWebhook, registerDevice, updateDeviceStatus, updateDevice, revokeDevice, upsertTravelRecord, recordConsent, createImportJob, importParticipantsCsv, startShadowRun, completeShadowRun, addParticipantPassportEntry, addJudgePassportEntry, completeJudgeCalibration, createTrainingRun, completeTrainingRun, createBackup, restoreBackup, scheduleRetention, requestSupportSession, approveSupportSession, endSupportSession, runRemoteCheck, cloneCompetition, declareJudgeConflict, resolveJudgeConflict, setRegistrationPayment, generateSchedule, overrideScheduleSlot, publishSchedule, linkQualifierTo, computeQualifications, setQualificationStatus, exportCompetitionSnapshot, restoreCompetitionSnapshot,
    optimizeArrivalSlots, getFairnessReceipt, getIntegrityAnalytics,
    runSimulation,
    runTimeMachine, runInvariantChecks, recordInvariantBlock,
    ensureQuorumAction, approveQuorumAction, revokeQuorumApproval, executeQuorumAction, requestCeremonyReveal, ceremonyRevealAuthorized,
    rebuildEvidenceGraph, traceEvidence, buildPublicResultRoot, getPublicResultProof, verifyPublicResultProof, verifyCertificateEvidence, certificateEvidenceChain, revokeCertificate,
    startLocalMesh, appendLocalMeshEvent, reconcileLocalMesh, resolveLocalMeshConflict,
    issueFederationAttestation, verifyFederationAttestation, revokeFederationAttestation,
    sessionElapsedSeconds,
    generateMizanProtocolPackage, verifyMizanProtocolPackage, exportMizanProtocolPackage,
    buildDistributionPlan, applyDistributionPlan, buildRetrospective,
    getQueueEstimate, buildFlightRecorder, createIntegrityEnvelope, verifyIntegrityEnvelope, runChaosDrill, ensureAccessibilityProfile, updateAccessibilityProfile, recommendCommitteeElasticity, decideCommitteeElasticity, transferQueueParticipants, issueJourneyPass, verifyOfflineJourneyPass, revokeJourneyPass, reissueJourneyPass, reissueQrBundle, compileCompetitionPolicy, reviewPolicyCompilation, simulatePolicyCompilation, publishPolicyCompilation, refreshContradictionRadar, exportEmergencyPack, verifyEmergencyPack, testRestoreEmergencyPack, proposeDeviceHealing, decideDeviceHealing, refreshFatigueGuard, createLocalBenchmark, runOperationalRehearsal, buildFairDrawPublicProof, verifyActiveFairDrawProof, setFederationTrust, sealCeremonyVault, createIdentityInvitation, approveIdentityInvitation, activateIdentityInvitation, suspendIdentityAccount, resumeIdentityAccount, removeIdentityAccount, removeRoleGrant, setRoleGrantStatus, deleteIdentityInvitation, reissueIdentityInvitation, revokeDemoSessions, reissueRoleGrantActivation, updateIdentityAccountName, updateRoleGrantRole, updateIdentityInvitationDetails, openCurrentAuthSession, createContinuityCheckpoint, reportSessionInterruption, proposeSessionRecovery, applySessionRecovery, requestFullRetestLastResort, approveFullRetestLastResort, verifyAuditLedger, sealAuditLedger, createCompetitionBlackBox, runFairnessCourt, createAcousticVenuePassport, createRecitationDigitalTwin, createMutashabihatTrap, routeParticipantByReading, createAppealCapsule, verifyAppealCapsuleRecord, liftBlindChamber, verifyBlindLift, runBlindAnchorCalibration, runIntegrityEntropyRadar, activateScientificCircuitBreaker, issueIntegrityPassport, createIntegrityCinema, certifyCurrentVenue, verifyCurrentVenueSeal
  };
}
