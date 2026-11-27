/**
 * Server-side translations (en / fr / ar): API error messages and push notification text.
 * Language = Accept-Language header (the apps send their current language). English is the source text:
 * a message with no entry below goes out unchanged.
 */

export const LANGS = ['en', 'fr', 'ar'];
export const normLang = (l) => { const x = String(l || '').slice(0, 2).toLowerCase(); return LANGS.includes(x) ? x : 'en'; };

const GENERIC = { fr: 'Une erreur est survenue. Veuillez réessayer.', ar: 'حدث خطأ. يرجى المحاولة مرة أخرى.' };

// English message → [French, Arabic]
const M = {
  'Access denied. No authentication token provided.': ["Accès refusé. Aucun jeton d'authentification fourni.", 'تم رفض الوصول. لم يتم تقديم رمز المصادقة.'],
  'Invalid or expired token.': ['Jeton invalide ou expiré.', 'الرمز غير صالح أو منتهي الصلاحية.'],
  'Permission denied. Unauthorized role.': ['Permission refusée. Rôle non autorisé.', 'تم رفض الإذن. الدور غير مصرّح به.'],
  'Session expired. Please link your booking again.': ['Session expirée. Veuillez lier à nouveau votre réservation.', 'انتهت الجلسة. يرجى ربط حجزك مرة أخرى.'],
  'Invalid email or password.': ['E-mail ou mot de passe invalide.', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'],
  'Email and password are required.': ["L'e-mail et le mot de passe sont requis.", 'البريد الإلكتروني وكلمة المرور مطلوبان.'],
  'Login successful!': ['Connexion réussie !', 'تم تسجيل الدخول بنجاح!'],
  'Account created successfully!': ['Compte créé avec succès !', 'تم إنشاء الحساب بنجاح!'],
  'An account with this email already exists.': ['Un compte avec cet e-mail existe déjà.', 'يوجد حساب بهذا البريد الإلكتروني مسبقاً.'],
  'Email already in use.': ['E-mail déjà utilisé.', 'البريد الإلكتروني مستخدم مسبقاً.'],
  'A valid email address is required.': ['Une adresse e-mail valide est requise.', 'يلزم عنوان بريد إلكتروني صالح.'],
  'Password must be at least 8 characters long.': ['Le mot de passe doit contenir au moins 8 caractères.', 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.'],
  'Passwords do not match.': ['Les mots de passe ne correspondent pas.', 'كلمتا المرور غير متطابقتين.'],
  'Full name is required.': ['Le nom complet est requis.', 'الاسم الكامل مطلوب.'],
  'Full name and phone are required.': ['Le nom complet et le téléphone sont requis.', 'الاسم الكامل والهاتف مطلوبان.'],
  'Doctor, patient full name, and phone number are required.': ['Le médecin, le nom complet du patient et le téléphone sont requis.', 'الطبيب والاسم الكامل للمريض ورقم الهاتف مطلوبة.'],
  'Doctor and patient name are required.': ['Le médecin et le nom du patient sont requis.', 'الطبيب واسم المريض مطلوبان.'],
  'Phone number must be exactly 8 digits.': ['Le numéro de téléphone doit comporter exactement 8 chiffres.', 'يجب أن يتكون رقم الهاتف من 8 أرقام بالضبط.'],
  'Reservation booked successfully.': ['Réservation effectuée avec succès.', 'تم الحجز بنجاح.'],
  'That time slot is already booked. Please choose another time.': ['Ce créneau est déjà réservé. Veuillez choisir un autre horaire.', 'هذا الموعد محجوز مسبقاً. يرجى اختيار وقت آخر.'],
  'The selected doctor is currently inactive or unavailable for booking.': ['Le médecin sélectionné est inactif ou indisponible pour la réservation.', 'الطبيب المحدد غير متاح للحجز حالياً.'],
  'Doctor not found or inactive.': ['Médecin introuvable ou inactif.', 'الطبيب غير موجود أو غير نشط.'],
  'Doctor not found.': ['Médecin introuvable.', 'الطبيب غير موجود.'],
  'Patient not found.': ['Patient introuvable.', 'المريض غير موجود.'],
  'User not found.': ['Utilisateur introuvable.', 'المستخدم غير موجود.'],
  'Booking not found.': ['Réservation introuvable.', 'الحجز غير موجود.'],
  'Reservation not found.': ['Réservation introuvable.', 'الحجز غير موجود.'],
  'Ticket not found.': ['Ticket introuvable.', 'التذكرة غير موجودة.'],
  'Queue ticket not found.': ['Ticket de file introuvable.', 'تذكرة الطابور غير موجودة.'],
  'Consultation not found.': ['Consultation introuvable.', 'الاستشارة غير موجودة.'],
  'Department not found.': ['Service introuvable.', 'القسم غير موجود.'],
  'Not found.': ['Introuvable.', 'غير موجود.'],
  'API route not found': ['Route API introuvable.', 'مسار الواجهة غير موجود.'],
  'No booking matches this code and phone number.': ['Aucune réservation ne correspond à ce code et à ce numéro.', 'لا يوجد حجز يطابق هذا الرمز ورقم الهاتف.'],
  'Reference code and phone number are required.': ['Le code de référence et le numéro de téléphone sont requis.', 'رمز المرجع ورقم الهاتف مطلوبان.'],
  'Reference code is required.': ['Le code de référence est requis.', 'رمز المرجع مطلوب.'],
  'Reference code not found. Please check your code and try again.': ['Code de référence introuvable. Vérifiez votre code et réessayez.', 'رمز المرجع غير موجود. تحقق من الرمز وحاول مرة أخرى.'],
  'Too many attempts. Please try again in 15 minutes.': ['Trop de tentatives. Réessayez dans 15 minutes.', 'محاولات كثيرة. يرجى المحاولة بعد 15 دقيقة.'],
  'Check-in successful!': ['Enregistrement réussi !', 'تم تسجيل الوصول بنجاح!'],
  'This reservation has been cancelled.': ['Cette réservation a été annulée.', 'تم إلغاء هذا الحجز.'],
  'This reservation has expired.': ['Cette réservation a expiré.', 'انتهت صلاحية هذا الحجز.'],
  'A future appointment cannot be marked as no-show.': ['Un rendez-vous futur ne peut pas être marqué comme absence.', 'لا يمكن تسجيل موعد مستقبلي كغياب.'],
  'Only appointments that are still booked can be cancelled or marked no-show.': ['Seuls les rendez-vous encore réservés peuvent être annulés ou marqués absents.', 'يمكن فقط إلغاء المواعيد المحجوزة أو تسجيلها كغياب.'],
  'Invalid action.': ['Action invalide.', 'إجراء غير صالح.'],
  'Invalid ticket status.': ['Statut de ticket invalide.', 'حالة التذكرة غير صالحة.'],
  'Invalid date.': ['Date invalide.', 'تاريخ غير صالح.'],
  'Invalid push token.': ['Jeton de notification invalide.', 'رمز الإشعارات غير صالح.'],
  'You can only edit your own schedule.': ['Vous ne pouvez modifier que votre propre planning.', 'يمكنك تعديل جدولك فقط.'],
  'Schedule saved.': ['Planning enregistré.', 'تم حفظ الجدول.'],
  'Doctor updated.': ['Médecin mis à jour.', 'تم تحديث الطبيب.'],
  'Patient removed.': ['Patient supprimé.', 'تمت إزالة المريض.'],
  'Cannot delete patient with active records.': ['Impossible de supprimer un patient ayant des dossiers actifs.', 'لا يمكن حذف مريض لديه سجلات نشطة.'],
  'Department deactivated.': ['Service désactivé.', 'تم تعطيل القسم.'],
  'Department name already exists.': ['Ce nom de service existe déjà.', 'اسم القسم موجود مسبقاً.'],
  'Department name is required.': ['Le nom du service est requis.', 'اسم القسم مطلوب.'],
  'Message content is required.': ['Le contenu du message est requis.', 'محتوى الرسالة مطلوب.'],
  'Not a member of this conversation.': ['Vous ne faites pas partie de cette conversation.', 'لست عضواً في هذه المحادثة.'],
  'Group name is required.': ['Le nom du groupe est requis.', 'اسم المجموعة مطلوب.'],
  'Only the target doctor can accept or reject.': ['Seul le médecin destinataire peut accepter ou refuser.', 'يمكن للطبيب المستهدف فقط القبول أو الرفض.'],
  'Internal server error occurred.': [GENERIC.fr, GENERIC.ar],
  // priority, notes, feedback
  'Invalid priority.': ['Priorité invalide.', 'أولوية غير صالحة.'],
  'A reason is required to mark a ticket urgent.': ['Un motif est requis pour marquer un ticket comme urgent.', 'يلزم ذكر سبب لتصنيف التذكرة كعاجلة.'],
  'This ticket is already closed.': ['Ce ticket est déjà clôturé.', 'هذه التذكرة مغلقة مسبقاً.'],
  'Note text is required.': ['Le texte de la note est requis.', 'نص الملاحظة مطلوب.'],
  'Note not found.': ['Note introuvable.', 'الملاحظة غير موجودة.'],
  'Only the treating doctor can add notes to this consultation.': ['Seul le médecin traitant peut ajouter des notes à cette consultation.', 'يمكن للطبيب المعالج فقط إضافة ملاحظات لهذه الاستشارة.'],
  'Only the author can change this note.': ["Seul l'auteur peut modifier cette note.", 'يمكن للكاتب فقط تعديل هذه الملاحظة.'],
  'Choose another doctor.': ['Choisissez un autre médecin.', 'اختر طبيباً آخر.'],
  'You can only share notes you wrote for this patient.': ['Vous ne pouvez partager que les notes que vous avez écrites pour ce patient.', 'يمكنك مشاركة الملاحظات التي كتبتها لهذا المريض فقط.'],
  'Access entry not found.': ['Autorisation introuvable.', 'إذن الوصول غير موجود.'],
  'Ratings must be between 1 and 5.': ['Les notes doivent être comprises entre 1 et 5.', 'يجب أن تكون التقييمات بين 1 و5.'],
  'Feedback is available after your consultation is completed.': ['Votre avis est possible une fois la consultation terminée.', 'يمكنك تقديم التقييم بعد اكتمال الاستشارة.'],
  'Feedback was already submitted for this consultation.': ['Un avis a déjà été envoyé pour cette consultation.', 'تم إرسال تقييم لهذه الاستشارة مسبقاً.'],
};

export function translateMessage(lang, text) {
  if (lang === 'en' || typeof text !== 'string') return text;
  if (M[text]) return M[text][lang === 'fr' ? 0 : 1];
  if (/^(Failed to |Server error)/.test(text)) return GENERIC[lang];
  return text;
}

/** Express middleware: sets req.lang and translates `message` in JSON responses. */
export function langMiddleware(req, res, next) {
  req.lang = normLang(req.headers['accept-language']);
  if (req.lang !== 'en') {
    const json = res.json.bind(res);
    res.json = (body) => json(body && typeof body === 'object' && 'message' in body ? { ...body, message: translateMessage(req.lang, body.message) } : body);
  }
  next();
}

// ── Push notification templates ──────────────────────────────────────────────
const P = {
  en: {
    calledT: "It's your turn", calledB: '{tn}: {dr} is ready for you. Please come in.',
    consultT: 'Your consultation has started', consultB: '{tn}: your consultation with {dr} has started.',
    cancelT: 'Your queue ticket was cancelled', cancelB: '{tn} with {dr} was cancelled. Please ask at reception if this is unexpected.',
    apptT: 'Your appointment was cancelled', apptB: 'Your appointment with {dr} on {date} ({ref}) was cancelled.',
    nearT: 'Your turn is approaching', nearNext: '{tn}: you are next (about {min} min).', nearAhead: '{tn}: {n} patient(s) ahead (about {min} min).',
    ticket: 'Ticket', theDoctor: 'the doctor',
  },
  fr: {
    calledT: "C'est votre tour", calledB: '{tn} : {dr} est prêt à vous recevoir. Veuillez entrer.',
    consultT: 'Votre consultation a commencé', consultB: '{tn} : votre consultation avec {dr} a commencé.',
    cancelT: 'Votre ticket a été annulé', cancelB: "{tn} avec {dr} a été annulé. Renseignez-vous à l'accueil si ce n'est pas prévu.",
    apptT: 'Votre rendez-vous a été annulé', apptB: 'Votre rendez-vous avec {dr} du {date} ({ref}) a été annulé.',
    nearT: 'Votre tour approche', nearNext: '{tn} : vous êtes le suivant (environ {min} min).', nearAhead: '{tn} : {n} patient(s) avant vous (environ {min} min).',
    ticket: 'Ticket', theDoctor: 'le médecin',
  },
  ar: {
    calledT: 'حان دورك', calledB: '{tn}: {dr} جاهز لاستقبالك. تفضّل بالدخول.',
    consultT: 'بدأت استشارتك', consultB: '{tn}: بدأت استشارتك مع {dr}.',
    cancelT: 'تم إلغاء تذكرتك', cancelB: '{tn} مع {dr} تم إلغاؤها. اسأل في الاستقبال إن لم يكن ذلك متوقعاً.',
    apptT: 'تم إلغاء موعدك', apptB: 'تم إلغاء موعدك مع {dr} بتاريخ {date} ({ref}).',
    nearT: 'اقترب دورك', nearNext: '{tn}: أنت التالي (حوالي {min} دقيقة).', nearAhead: '{tn}: {n} مريض قبلك (حوالي {min} دقيقة).',
    ticket: 'تذكرة', theDoctor: 'الطبيب',
  },
};
export const DATE_LOCALE = { en: 'en-GB', fr: 'fr-FR', ar: 'ar-u-nu-latn' };

export const tp = (lang, key, vars = {}) =>
  (P[lang]?.[key] ?? P.en[key]).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
