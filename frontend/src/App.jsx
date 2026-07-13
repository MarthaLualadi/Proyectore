import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  Leaf, 
  Trash2, 
  FileText, 
  Bell, 
  Users, 
  Calendar, 
  AlertTriangle, 
  PlusCircle, 
  CheckCircle, 
  MessageSquare, 
  LogOut, 
  UserPlus, 
  Edit, 
  MapPin, 
  Weight, 
  Clock, 
  Download, 
  Check, 
  BookOpen, 
  AlertCircle 
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// Configuración global de Axios
axios.defaults.withCredentials = true;

// Tipos de materiales disponibles para Hogar
const MATERIAL_TYPES = ['Plástico', 'Vidrio', 'Cartón', 'Papel', 'Metal', 'Orgánico', 'Otros'];

// Horas militares estándar para el selector descolgable
const MILITARY_HOURS = Array.from({ length: 24 }, (_, i) => {
  const hour = i.toString().padStart(2, '0');
  return `${hour}:00`;
});

function App() {
  // Estado de Autenticación y Sesión
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  
  // Datos del Formulario de Autenticación
  const [authForm, setAuthForm] = useState({
    id: '',
    nombres: '',
    apellidos: '',
    correo: '',
    password: '',
    role: 'Hogar',
    acceptedDataPolicy: false
  });

  // Pestaña activa del Dashboard
  const [activeTab, setActiveTab] = useState('');

  // Mensajes de Alerta
  const [alert, setAlert] = useState({ type: '', message: '' });

  // Estados de datos obtenidos de la API
  const [materials, setMaterials] = useState([]);
  const [events, setEvents] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [availableAlerts, setAvailableAlerts] = useState([]);
  const [activities, setActivities] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [claimingIds, setClaimingIds] = useState([]);

  // Estado del Formulario de Registro de Material (Hogar)
  const [materialForm, setMaterialForm] = useState({
    materialType: 'Plástico',
    quantity: '',
    address: '',
    collectionDate: '',
    collectionTime: '08:00',
    description: ''
  });

  // Estado del Formulario de Registro de Actividades (Reciclador)
  const [activityForm, setActivityForm] = useState({
    quantityCollected: '',
    route: '',
    notes: '',
    alertId: ''
  });

  // Estado de Comentarios/Feedback de Alertas (Reciclador)
  const [feedbackState, setFeedbackState] = useState({
    alertId: '',
    feedbackText: ''
  });

  // Estado del Formulario de Eventos (Admin)
  const [eventForm, setEventForm] = useState({
    title: '',
    description: '',
    eventType: 'Horario',
    scheduledDate: ''
  });

  // Estado del Formulario de Reportes (Admin)
  const [reportFilter, setReportFilter] = useState({
    startDate: '',
    endDate: ''
  });

  // Estado del Formulario de Usuarios (Admin)
  const [userForm, setUserForm] = useState({
    userId: '', // vacío si es creación
    id: '',
    nombres: '',
    apellidos: '',
    correo: '',
    password: '',
    role: 'Hogar',
    isActive: true
  });
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);

  // Guardar sesión en localStorage para persistencia básica
  useEffect(() => {
    if (user) {
      localStorage.setItem('user', JSON.stringify(user));
      // Establecer pestaña activa por defecto según el rol
      if (!activeTab) {
        if (user.role === 'Hogar') setActiveTab('register-material');
        else if (user.role === 'Reciclador') setActiveTab('alerts');
        else if (user.role === 'Administrador') setActiveTab('users');
        else if (user.role === 'Administrador Local') setActiveTab('reports');
      }
    } else {
      localStorage.removeItem('user');
      setActiveTab('');
    }
  }, [user, activeTab]);

  // Cargar datos al cambiar de pestaña
  useEffect(() => {
    if (!user) return;
    
    if (activeTab === 'history' && user.role === 'Hogar') {
      fetchMyMaterials();
    } else if (activeTab === 'notifications') {
      fetchEvents();
    } else if (activeTab === 'alerts' && user.role === 'Reciclador') {
      fetchMyAlerts();
      fetchAvailableAlerts();
    } else if (activeTab === 'activities' && user.role === 'Reciclador') {
      fetchMyActivities();
    } else if (activeTab === 'reports' && user.role === 'Hogar') {
      fetchMyMaterials();
    } else if (activeTab === 'reports' && user.role === 'Reciclador') {
      fetchMyActivities();
    } else if (activeTab === 'users' && user.role === 'Administrador') {
      fetchUsers();
    } else if (activeTab === 'assignments' && user.role === 'Administrador') {
      fetchPendingMaterials();
      fetchUsers(); // Para listar recicladores
    } else if (activeTab === 'reports' && user.role === 'Administrador') {
      fetchPendingMaterials(); // O cargar históricos si los hay
    } else if (activeTab === 'reports' && user.role === 'Administrador Local') {
      fetchPendingMaterials();
      fetchAvailableAlerts();
      fetchAllActivities();
    }
  }, [activeTab, user]);

  // Polling para actualizaciones en tiempo real (cada 5s) cuando reciclador está en pestaña 'alerts'
  useEffect(() => {
    if (!user || user.role !== 'Reciclador' || activeTab !== 'alerts') return;
    // carga inmediata
    fetchMyAlerts();
    fetchAvailableAlerts();
    const iv = setInterval(() => {
      fetchMyAlerts();
      fetchAvailableAlerts();
    }, 5000);
    return () => clearInterval(iv);
  }, [user, activeTab]);

  // Mostrar alertas temporales
  const showAlert = (type, message) => {
    setAlert({ type, message });
    setTimeout(() => setAlert({ type: '', message: '' }), 6000);
  };

  // Helper para guardar PDF como descarga
  const savePdfDocument = (doc, filename) => {
    try {
      if (typeof autoTable !== 'function') {
        console.error('AutoTable no está disponible.');
        showAlert('error', 'No se pudo generar el reporte: falta la librería de tablas PDF.');
        return false;
      }

      if (typeof doc.save === 'function') {
        doc.save(filename);
        return true;
      }

      if (typeof doc.output !== 'function') {
        console.error('jsPDF output no está disponible.');
        showAlert('error', 'No se pudo generar el archivo PDF.');
        return false;
      }

      let blob;
      try {
        blob = doc.output('blob');
      } catch (err) {
        const arrayBuffer = doc.output('arraybuffer');
        blob = new Blob([arrayBuffer], { type: 'application/pdf' });
      }

      if (!blob) {
        console.error('No se creó el blob del PDF.');
        showAlert('error', 'No se pudo generar el archivo PDF.');
        return false;
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return true;
    } catch (error) {
      console.error('Error guardando PDF:', error);
      showAlert('error', 'Ocurrió un error al descargar el archivo PDF. Intentando abrirlo en una nueva pestaña...');
      try {
        if (!blob) {
          const arrayBuffer = doc.output('arraybuffer');
          blob = new Blob([arrayBuffer], { type: 'application/pdf' });
        }
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        return true;
      } catch (innerError) {
        console.error('Error abriendo el PDF en nueva pestaña:', innerError);
        showAlert('error', 'No se pudo abrir el PDF en nueva pestaña.');
        return false;
      }
    }
  };

  const parseDateValue = (value) => {
    if (!value) return null;
    if (value instanceof Date) {
      return isNaN(value.getTime()) ? null : value;
    }

    const stringVal = value.toString().trim();

    // Detect ISO date or ISO datetime, preserving only year-month-day to avoid timezone shifts
    const isoMatch = stringVal.match(/^(\d{4})[\/-](\d{2})[\/-](\d{2})(?:[T\s].*)?$/);
    if (isoMatch) {
      const [, year, month, day] = isoMatch;
      const parsed = new Date(Number(year), Number(month) - 1, Number(day));
      return isNaN(parsed) ? null : parsed;
    }

    // Detect dd/mm/yyyy, dd-mm-yyyy or dd.mm.yyyy formats
    const humanMatch = stringVal.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?:[T\s].*)?$/);
    if (humanMatch) {
      let [, day, month, year] = humanMatch;
      day = day.padStart(2, '0');
      month = month.padStart(2, '0');
      if (year.length === 2) {
        const yearNumber = Number(year);
        year = yearNumber < 70 ? `20${year}` : `19${year}`;
      }
      const parsed = new Date(Number(year), Number(month) - 1, Number(day));
      return isNaN(parsed) ? null : parsed;
    }

    // Fallback: if the browser can parse it natively use it
    const fallback = new Date(stringVal);
    return isNaN(fallback) ? null : fallback;
  };

  const getDateOnly = (date) => {
    const parsed = parseDateValue(date);
    if (!parsed) return null;
    const copy = new Date(parsed.getTime());
    copy.setHours(0, 0, 0, 0);
    return copy;
  };

  const addDailyWeightSummary = (doc, filteredItems, dateKeyAccessor, weightAccessor) => {
    const totalsByDay = filteredItems.reduce((acc, item) => {
      const dateValue = parseDateValue(dateKeyAccessor(item));
      if (!dateValue || isNaN(dateValue)) return acc;
      const dayLabel = dateValue.toLocaleDateString();
      acc[dayLabel] = (acc[dayLabel] || 0) + Number(weightAccessor(item) || 0);
      return acc;
    }, {});

    const summaryRows = Object.entries(totalsByDay).map(([date, total]) => [date, `${total.toFixed(1)} kg`]);
    const grandTotal = Object.values(totalsByDay).reduce((sum, value) => sum + value, 0);
    const startY = doc.lastAutoTable?.finalY ? doc.lastAutoTable.finalY + 16 : 90;

    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text('Resumen de peso por día', 15, startY);

    autoTable(doc, {
      startY: startY + 8,
      head: [['Fecha', 'Peso Total']],
      body: summaryRows,
      headStyles: { fillColor: [16, 185, 129], textColor: [255, 255, 255] },
      theme: 'striped',
      margin: { left: 15, right: 15 }
    });

    doc.setFontSize(11);
    doc.setTextColor(50, 50, 50);
    const footerY = doc.lastAutoTable?.finalY ? doc.lastAutoTable.finalY + 10 : startY + 40;
    doc.text(`Peso total acumulado: ${grandTotal.toFixed(1)} kg`, 15, footerY);
  };

  // --- SOLICITUDES API ---

  // Auth: Registro
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!authForm.acceptedDataPolicy) {
      showAlert('error', 'Debe aceptar la Ley de Tratamiento de Datos 1581 de 2012 para registrarse.');
      return;
    }
    try {
      const payload = {
        id: authForm.id,
        nombres: authForm.nombres,
        apellidos: authForm.apellidos,
        correo: authForm.correo,
        password: authForm.password,
        role: authForm.role,
        acceptedDataPolicy: true
      };
      const response = await axios.post('/api/auth/register', payload);
      showAlert('success', 'Registro exitoso. Ahora puedes iniciar sesión.');
      setAuthMode('login');
      // Limpiar formulario
      setAuthForm({ id: '', nombres: '', apellidos: '', correo: '', password: '', role: 'Hogar', acceptedDataPolicy: false });
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error en el registro de usuario.');
    }
  };

  // Auth: Login
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    try {
      const response = await axios.post('/api/auth/login', {
        correo: authForm.correo,
        password: authForm.password
      });
      const userData = response.data?.data || response.data?.user || response.data;
      if (!userData) throw new Error('No se recibió información de usuario desde el servidor.');
      const resolvedRole = (userData.role || userData.userRole || userData.rol || '').toString();
      const resolvedLower = resolvedRole.toLowerCase();
      const normalizedRole = resolvedLower === 'reciclador'
        ? 'Reciclador'
        : resolvedLower === 'hogar'
        ? 'Hogar'
        : resolvedLower === 'administrador' || resolvedLower === 'admin'
        ? 'Administrador'
        : resolvedLower === 'administrador local' || resolvedLower === 'admin local'
        ? 'Administrador Local'
        : resolvedRole;
      const normalizedUser = {
        ...userData,
        _id: userData._id || userData.id || userData.userId,
        nombres: userData.nombres || userData.firstName || userData.name || '',
        apellidos: userData.apellidos || userData.lastName || '',
        correo: userData.correo || userData.email || '',
        role: normalizedRole
      };
      setUser(normalizedUser);
      showAlert('success', 'Inicio de sesión exitoso.');
    } catch (error) {
      const message = error.response?.data?.message
        || error.response?.data?.error
        || error.response?.data?.msg
        || error.message
        || 'Credenciales inválidas o usuario inactivo.';
      showAlert('error', message);
      console.error('Error de login:', error.response?.data || error.message);
    }
  };

  // Auth: Logout
  const handleLogout = async () => {
    try {
      await axios.post('/api/auth/logout');
      setUser(null);
      localStorage.removeItem('user');
      showAlert('success', 'Sesión cerrada con éxito.');
    } catch (error) {
      setUser(null);
      localStorage.removeItem('user');
    }
  };

  // Hogar: Registrar Material (RF01)
  const handleMaterialSubmit = async (e) => {
    e.preventDefault();
    
    // Validación de peso con un decimal
    const qty = parseFloat(materialForm.quantity);
    if (isNaN(qty) || qty <= 0) {
      showAlert('error', 'El peso debe ser un número positivo.');
      return;
    }

    // Formatear cantidad a 1 decimal
    const formattedQty = Number(qty.toFixed(1));

    try {
      const payload = {
        materialType: materialForm.materialType,
        quantity: formattedQty,
        address: materialForm.address,
        collectionSchedule: materialForm.collectionDate,
        collectionTime: materialForm.collectionTime,
        description: materialForm.description,
        unit: 'kg'
      };

      const resp = await axios.post('/api/materials', payload);
      showAlert('success', 'Material registrado correctamente.');
      setMaterialForm({
        materialType: 'Plástico',
        quantity: '',
        address: '',
        collectionDate: '',
        collectionTime: '08:00',
        description: ''
      });

      try {
        const materialId = resp.data?.data?._id || resp.data?._id;
        if (materialId) {
          // Crear una única alerta disponible para que los recicladores la reclamen
          await axios.post('/api/alerts', { materialId });
          showAlert('success', 'Alerta creada y disponible para recicladores.');
        }
      } catch (err) {
        console.error('No se pudo crear alerta automáticamente:', err);
      }
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error al registrar el material.');
    }
  };

  // Hogar: Ver mis materiales registrados
  const fetchMyMaterials = async () => {
    try {
      const response = await axios.get('/api/materials/my');
      setMaterials(response.data.data);
    } catch (error) {
      console.error(error);
    }
  };

  // Reciclador: Ver mis alertas asignadas (RF03)
  const fetchMyAlerts = async () => {
    try {
      const response = await axios.get('/api/alerts/my');
      setAlerts(response.data.data);
    } catch (error) {
      console.error(error);
    }
  };

  // Reciclador: Ver alertas disponibles para ser reclamadas
  const fetchAvailableAlerts = async () => {
    try {
      const response = await axios.get('/api/alerts/available');
      setAvailableAlerts(response.data.data || response.data);
    } catch (error) {
      console.error('Error fetching available alerts', error);
    }
  };

  // Reciclador: Tomar/Reclamar alerta disponible (el backend debe manejar la exclusividad)
  const handleClaimAlert = async (alertId) => {
    try {
      // Optimistically disable button
      setClaimingIds(prev => [...prev, alertId]);
      // Enviar el id del reciclador para que el backend lo asigne de forma exclusiva
      const recyclerId = user?._id;
      if (!recyclerId) throw new Error('Usuario no autenticado');
      await axios.post(`/api/alerts/${alertId}/assign`, { recyclerId });
      showAlert('success', 'Alerta tomada con éxito.');
      await Promise.all([fetchAvailableAlerts(), fetchMyAlerts()]);
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'No se pudo tomar la alerta.');
      fetchAvailableAlerts();
      fetchMyAlerts();
    }
    finally {
      setClaimingIds(prev => prev.filter(id => id !== alertId));
    }
  };

  // Reciclador: Confirmar alerta (RF03)
  const handleConfirmAlert = async (alertId) => {
    try {
      await axios.post(`/api/alerts/${alertId}/confirm`);
      showAlert('success', 'Recepción de alerta confirmada.');
      fetchMyAlerts();
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error al confirmar alerta.');
    }
  };

  // Reciclador: Enviar feedback de la alerta (RF03)
  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    if (!feedbackState.feedbackText.trim()) return;
    try {
      await axios.post(`/api/alerts/${feedbackState.alertId}/feedback`, {
        feedback: feedbackState.feedbackText
      });
      showAlert('success', 'Retroalimentación enviada.');
      setFeedbackState({ alertId: '', feedbackText: '' });
      fetchMyAlerts();
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error al enviar retroalimentación.');
    }
  };

  // Reciclador: Registrar actividad rápidamente desde alerta confirmada
  const handleQuickRegisterActivity = async (alertData) => {
    try {
      const qty = alertData.material?.quantity;
      if (!qty || qty <= 0) {
        showAlert('error', 'La cantidad de la alerta no es válida.');
        return;
      }

      const payload = {
        quantityCollected: qty,
        route: `Recolección desde alerta ${alertData.material?.materialType}`,
        notes: `Recolección efectiva vinculada a material ${alertData.material?.materialType} en ${alertData.material?.address}`,
        alertId: alertData._id
      };

      await axios.post('/api/activities', payload);
      showAlert('success', 'Recolección registrada como efectiva.');
      fetchMyAlerts();
      fetchMyActivities();
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error al registrar recolección efectiva.');
    }
  };

  // Reciclador: Registrar Actividad (RF06)
  const handleActivitySubmit = async (e) => {
    e.preventDefault();
    const qty = parseFloat(activityForm.quantityCollected);
    if (isNaN(qty) || qty <= 0) {
      showAlert('error', 'La cantidad debe ser un número positivo.');
      return;
    }

    try {
      const payload = {
        quantityCollected: qty,
        route: activityForm.route,
        notes: activityForm.notes,
        alertId: activityForm.alertId || undefined
      };

      await axios.post('/api/activities', payload);
      showAlert('success', 'Actividad registrada con éxito.');
      setActivityForm({ quantityCollected: '', route: '', notes: '', alertId: '' });
      if (activeTab === 'activities') {
        fetchMyActivities();
      } else {
        setActiveTab('activities');
      }
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error al registrar actividad.');
    }
  };

  // Reciclador: Ver actividades
  const fetchMyActivities = async () => {
    try {
      const response = await axios.get('/api/activities/my');
      setActivities(response.data.data);
    } catch (error) {
      console.error(error);
    }
  };

  // Administrador Local: Ver todas las actividades (recolecciones efectivas)
  const fetchAllActivities = async () => {
    try {
      const response = await axios.get('/api/activities');
      setActivities(response.data.data || response.data);
    } catch (error) {
      console.error('Error fetching all activities', error);
    }
  };

  // Todos: Cargar eventos y horarios (RF07)
  const fetchEvents = async () => {
    try {
      const response = await axios.get('/api/events/active');
      setEvents(response.data.data);
    } catch (error) {
      console.error(error);
    }
  };

  // Todos: Confirmar notificación de evento (RF07)
  const handleConfirmEvent = async (eventId) => {
    try {
      await axios.post(`/api/events/${eventId}/confirm`);
      showAlert('success', 'Notificación confirmada.');
      fetchEvents();
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error al confirmar evento.');
    }
  };

  // Admin: Obtener usuarios (RF05)
  const fetchUsers = async () => {
    try {
      const response = await axios.get('/api/users');
      setUsersList(response.data.data || response.data);
    } catch (error) {
      console.error(error);
    }
  };

  // Admin: Crear o modificar usuario (RF05)
  const handleUserFormSubmit = async (e) => {
    e.preventDefault();
    if (!userForm.id || !userForm.nombres || !userForm.apellidos || !userForm.correo || (!userForm.userId && !userForm.password)) {
      showAlert('error', 'Todos los campos son obligatorios.');
      return;
    }

    try {
      if (userForm.userId) {
        // Modificar
        await axios.put(`/api/users/${userForm.userId}`, {
          documentId: userForm.id,
          firstName: userForm.nombres,
          lastName: userForm.apellidos,
          email: userForm.correo,
          role: userForm.role,
          isActive: userForm.isActive
        });
        showAlert('success', 'Usuario modificado con éxito.');
      } else {
        // Crear
        await axios.post('/api/users', {
          documentId: userForm.id,
          firstName: userForm.nombres,
          lastName: userForm.apellidos,
          email: userForm.correo,
          password: userForm.password,
          role: userForm.role
        });
        showAlert('success', 'Usuario creado con éxito.');
      }
      setIsUserModalOpen(false);
      fetchUsers();
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error al guardar usuario.');
    }
  };

  // Admin: Eliminar usuario (RF05)
  const handleDeleteUser = async (userId) => {
    if (!window.confirm('¿Está seguro de que desea eliminar este usuario?')) return;
    try {
      await axios.delete(`/api/users/${userId}`);
      showAlert('success', 'Usuario eliminado.');
      fetchUsers();
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error al eliminar usuario.');
    }
  };

  // Admin: Cargar materiales pendientes
  const fetchPendingMaterials = async () => {
    try {
      const response = await axios.get('/api/materials/pending');
      setMaterials(response.data.data);
    } catch (error) {
      console.error(error);
    }
  };

  // Admin: Asignar material a reciclador (RF03)
  const handleAssignAlert = async (materialId, recyclerId) => {
    if (!recyclerId) {
      showAlert('error', 'Debe seleccionar un reciclador.');
      return;
    }
    try {
      await axios.post('/api/alerts', { materialId, recyclerId });
      showAlert('success', 'Alerta asignada al reciclador.');
      fetchPendingMaterials();
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error al asignar material.');
    }
  };

  // Admin: Crear Evento / Cambio de horario (RF07)
  const handleEventSubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.post('/api/events', {
        title: eventForm.title,
        description: eventForm.description,
        eventType: eventForm.eventType,
        scheduledDate: eventForm.scheduledDate
      });
      showAlert('success', 'Evento/Horario programado y notificado.');
      setEventForm({ title: '', description: '', eventType: 'Horario', scheduledDate: '' });
      fetchEvents();
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Error al programar evento.');
    }
  };

  // Admin: Generar reporte PDF por rango de fechas (RF02)
  const handleGeneratePDFReport = () => {
    if (!reportFilter.startDate || !reportFilter.endDate) {
      showAlert('error', 'Seleccione la fecha de inicio y fin.');
      return;
    }

    const start = getDateOnly(reportFilter.startDate);
    const end = getDateOnly(reportFilter.endDate);
    if (!start || !end) {
      showAlert('error', 'Las fechas seleccionadas no son válidas.');
      return;
    }
    end.setHours(23, 59, 59, 999);

    // Filtrar los materiales recolectados que estén en el rango de fechas
    // Para propósitos del demo de reportes, usaremos los materiales cargados del backend, o podemos hacer fetch.
    // Filtrar por collectionSchedule o updatedAt. Usaremos collectionSchedule como la fecha del dato ingresado.
    const filtered = materials.filter(m => {
      const mDate = getDateOnly(m.collectionSchedule || m.createdAt);
      return mDate && mDate >= start && mDate <= end;
    });

    if (filtered.length === 0) {
      showAlert('error', 'No hay datos registrados en el rango de fechas seleccionado.');
      return;
    }

    // Generar PDF con jsPDF y jsPDF-AutoTable
    const doc = new jsPDF();
    doc.setFont('helvetica');

    // Título y encabezado
    doc.setFillColor(16, 185, 129); // Verde primary
    doc.rect(0, 0, 220, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.text('ReciclaYa - Reporte de Reciclaje', 15, 25);
    
    doc.setTextColor(50, 50, 50);
    doc.setFontSize(11);
    doc.text(`Rango del Reporte: ${reportFilter.startDate} al ${reportFilter.endDate}`, 15, 48);
    doc.text(`Generado el: ${new Date().toLocaleString()}`, 15, 54);
    
    // Estadísticas
    const totalWeight = filtered.reduce((sum, m) => sum + m.quantity, 0);
    const count = filtered.length;
    doc.text(`Total Materiales Registrados: ${count}`, 15, 64);
    doc.text(`Total Peso Acumulado: ${totalWeight.toFixed(1)} kg`, 15, 70);

    // Tabla de detalles
    const tableData = filtered.map((m, index) => [
      index + 1,
      m.user?.firstName ? `${m.user.firstName} ${m.user.lastName}` : 'Hogar',
      m.materialType,
      `${m.quantity.toFixed(1)} kg`,
      m.address || 'No registrada',
      new Date(m.collectionSchedule).toLocaleDateString(),
      m.collectionTime || '08:00',
      m.status
    ]);

    autoTable(doc, {
      startY: 78,
      head: [['#', 'Usuario Hogar', 'Tipo Material', 'Cantidad', 'Dirección', 'Fecha Rec.', 'Hora Rec.', 'Estado']],
      body: tableData,
      headStyles: { fillColor: [16, 185, 129] },
      theme: 'striped'
    });

    addDailyWeightSummary(
      doc,
      filtered,
      (item) => item.collectionSchedule || item.createdAt,
      (item) => item.quantity
    );

    if (savePdfDocument(doc, `Reporte_Reciclaje_${reportFilter.startDate}_a_${reportFilter.endDate}.pdf`)) {
      showAlert('success', 'Reporte PDF descargado con éxito.');
    }
  };  

  // Administrador Local: Generar reporte consolidado de Hogar y Alertas de Reciclador
  const handleGeneratePDFReportAdministradorLocalHogar = () => {
    if (!reportFilter.startDate || !reportFilter.endDate) {
      showAlert('error', 'Seleccione la fecha de inicio y fin.');
      return;
    }

    const start = getDateOnly(reportFilter.startDate);
    const end = getDateOnly(reportFilter.endDate);
    if (!start || !end) {
      showAlert('error', 'Las fechas seleccionadas no son válidas.');
      return;
    }
    end.setHours(23, 59, 59, 999);

    const filteredMaterials = materials.filter(m => {
      const mDate = getDateOnly(m.collectionSchedule || m.createdAt);
      return mDate && mDate >= start && mDate <= end;
    });

    if (filteredMaterials.length === 0) {
      showAlert('error', 'No hay materiales de Hogar en el rango de fechas seleccionado.');
      return;
    }

    const doc = new jsPDF();
    doc.setFont('helvetica');

    doc.setFillColor(16, 185, 129);
    doc.rect(0, 0, 220, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.text('Reporte Local - Hogar', 15, 25);

    doc.setTextColor(50, 50, 50);
    doc.setFontSize(11);
    doc.text(`Rango del Reporte: ${reportFilter.startDate} al ${reportFilter.endDate}`, 15, 48);
    doc.text(`Generado el: ${new Date().toLocaleString()}`, 15, 54);
    doc.text(`Total Materiales Hogar: ${filteredMaterials.length}`, 15, 64);
    doc.text(`Peso Total Acumulado: ${filteredMaterials.reduce((sum, m) => sum + (m.quantity || 0), 0).toFixed(1)} kg`, 15, 70);

    const materialRows = filteredMaterials.map((m, index) => {
      const dateValue = getDateOnly(m.collectionSchedule || m.createdAt);
      return [
        index + 1,
        m.user?.firstName ? `${m.user.firstName} ${m.user.lastName}` : 'Hogar',
        m.materialType,
        `${(m.quantity || 0).toFixed(1)} kg`,
        m.address || 'No registrada',
        dateValue ? dateValue.toLocaleDateString() : 'Fecha inválida',
        m.collectionTime || '08:00',
        m.status || 'Pendiente'
      ];
    });

    autoTable(doc, {
      startY: 80,
      head: [['#', 'Hogar', 'Tipo Material', 'Cantidad', 'Dirección', 'Fecha Rec.', 'Hora', 'Estado']],
      body: materialRows,
      headStyles: { fillColor: [16, 185, 129], textColor: [255, 255, 255] },
      theme: 'striped',
      margin: { left: 15, right: 15 }
    });

    addDailyWeightSummary(
      doc,
      filteredMaterials,
      (item) => item.collectionSchedule || item.createdAt,
      (item) => item.quantity
    );

    if (savePdfDocument(doc, `Reporte_Local_Hogar_${reportFilter.startDate}_a_${reportFilter.endDate}.pdf`)) {
      showAlert('success', 'Reporte local de Hogar descargado exitosamente.');
    }
  };

  const handleGeneratePDFReportAdministradorLocalEfectivas = () => {
    if (!reportFilter.startDate || !reportFilter.endDate) {
      showAlert('error', 'Seleccione la fecha de inicio y fin.');
      return;
    }

    const start = getDateOnly(reportFilter.startDate);
    const end = getDateOnly(reportFilter.endDate);
    if (!start || !end) {
      showAlert('error', 'Las fechas seleccionadas no son válidas.');
      return;
    }
    end.setHours(23, 59, 59, 999);

    const filteredActivities = activities.filter(a => {
      const aDate = getDateOnly(a.collectionDate || a.createdAt);
      return aDate && aDate >= start && aDate <= end;
    });

    if (filteredActivities.length === 0) {
      showAlert('error', 'No hay recolecciones efectivas en el rango de fechas seleccionado.');
      return;
    }

    const doc = new jsPDF();
    doc.setFont('helvetica');

    doc.setFillColor(16, 185, 129);
    doc.rect(0, 0, 220, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.text('Reporte Local - Recolecciones Efectivas', 15, 25);

    doc.setTextColor(50, 50, 50);
    doc.setFontSize(11);
    doc.text(`Rango del Reporte: ${reportFilter.startDate} al ${reportFilter.endDate}`, 15, 48);
    doc.text(`Generado el: ${new Date().toLocaleString()}`, 15, 54);
    doc.text(`Total Recolecciones Efectivas: ${filteredActivities.length}`, 15, 64);
    doc.text(`Peso Total Recolectado: ${filteredActivities.reduce((sum, a) => sum + (a.quantityCollected || 0), 0).toFixed(1)} kg`, 15, 70);

    const activityRows = filteredActivities.map((a, index) => {
      const dateValue = getDateOnly(a.collectionDate || a.createdAt);
      return [
        index + 1,
        a.quantityCollected ? `${a.quantityCollected.toFixed(1)} kg` : '0.0 kg',
        a.route || 'No especificada',
        a.notes || 'Sin notas',
        dateValue ? dateValue.toLocaleDateString() : 'Fecha inválida',
        a.status || 'Completada'
      ];
    });

    autoTable(doc, {
      startY: 80,
      head: [['#', 'Cantidad', 'Ruta', 'Notas', 'Fecha', 'Estado']],
      body: activityRows,
      headStyles: { fillColor: [16, 185, 129], textColor: [255, 255, 255] },
      theme: 'striped',
      margin: { left: 15, right: 15 }
    });

    addDailyWeightSummary(
      doc,
      filteredActivities,
      (item) => item.collectionDate || item.createdAt,
      (item) => item.quantityCollected
    );

    if (savePdfDocument(doc, `Reporte_Local_Efectivas_${reportFilter.startDate}_a_${reportFilter.endDate}.pdf`)) {
      showAlert('success', 'Reporte local de recolecciones efectivas descargado exitosamente.');
    }
  };

  // Hogar: Generar reporte PDF de mis recolecciones
  const handleGeneratePDFReportHogar = () => {
    if (!reportFilter.startDate || !reportFilter.endDate) {
      showAlert('error', 'Seleccione la fecha de inicio y fin.');
      return;
    }

    const start = getDateOnly(reportFilter.startDate);
    const end = getDateOnly(reportFilter.endDate);
    if (!start || !end) {
      showAlert('error', 'Las fechas seleccionadas no son válidas.');
      return;
    }
    end.setHours(23, 59, 59, 999);

    // Filtrar mis materiales en el rango de fechas
    const filtered = materials.filter(m => {
      const mDate = getDateOnly(m.collectionSchedule || m.createdAt);
      return mDate && mDate >= start && mDate <= end;
    });

    if (filtered.length === 0) {
      showAlert('error', 'No hay registros de recolección en el rango de fechas seleccionado.');
      return;
    }

    // Generar PDF con jsPDF
    const doc = new jsPDF();
    doc.setFont('helvetica');

    // Encabezado
    doc.setFillColor(16, 185, 129);
    doc.rect(0, 0, 220, 35, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.text('Mi Reporte de Recolecciones', 15, 22);
    
    // Información del usuario y rango
    doc.setTextColor(50, 50, 50);
    doc.setFontSize(10);
    doc.text(`Usuario: ${user.nombres} ${user.apellidos}`, 15, 45);
    doc.text(`Rango de Fechas: ${reportFilter.startDate} al ${reportFilter.endDate}`, 15, 51);
    doc.text(`Generado el: ${new Date().toLocaleString()}`, 15, 57);
    
    // Estadísticas
    const totalWeight = filtered.reduce((sum, m) => sum + m.quantity, 0);
    const totalMaterials = filtered.length;
    doc.setFontSize(11);
    doc.setTextColor(16, 185, 129);
    doc.text(`Total de Recolecciones: ${totalMaterials}`, 15, 67);
    doc.text(`Peso Total: ${totalWeight.toFixed(1)} kg`, 15, 73);
    
    // Tabla
    const tableData = filtered.map((m, index) => [
      index + 1,
      m.materialType,
      `${m.quantity.toFixed(1)} kg`,
      m.address || 'No registrada',
      new Date(m.collectionSchedule).toLocaleDateString(),
      m.collectionTime || '08:00',
      m.status
    ]);

    autoTable(doc, {
      startY: 80,
      head: [['#', 'Tipo de Material', 'Cantidad', 'Dirección', 'Fecha Programada', 'Hora', 'Estado']],
      body: tableData,
      headStyles: { fillColor: [16, 185, 129], textColor: [255, 255, 255] },
      bodyStyles: { textColor: [50, 50, 50] },
      alternateRowStyles: { fillColor: [240, 245, 250] },
      theme: 'striped',
      margin: { left: 15, right: 15 }
    });

    addDailyWeightSummary(
      doc,
      filtered,
      (item) => item.collectionSchedule || item.createdAt,
      (item) => item.quantity
    );

    if (savePdfDocument(doc, `Reporte_Mis_Recolecciones_${reportFilter.startDate}_a_${reportFilter.endDate}.pdf`)) {
      showAlert('success', 'Reporte descargado exitosamente.');
    }
  };  

  // Reciclador: Generar reporte PDF de mis actividades de recolección
  const handleGeneratePDFReportReciclador = () => {
    if (!reportFilter.startDate || !reportFilter.endDate) {
      showAlert('error', 'Seleccione la fecha de inicio y fin.');
      return;
    }

    const start = getDateOnly(reportFilter.startDate);
    const end = getDateOnly(reportFilter.endDate);
    if (!start || !end) {
      showAlert('error', 'Las fechas seleccionadas no son válidas.');
      return;
    }
    end.setHours(23, 59, 59, 999);

    // Filtrar mis actividades en el rango de fechas
    const filtered = activities.filter(a => {
      const aDate = getDateOnly(a.collectionDate || a.createdAt);
      return aDate && aDate >= start && aDate <= end;
    });

    if (filtered.length === 0) {
      showAlert('error', 'No hay registros de recolecciones en el rango de fechas seleccionado.');
      return;
    }

    // Generar PDF
    const doc = new jsPDF();
    doc.setFont('helvetica');

    // Encabezado
    doc.setFillColor(16, 185, 129);
    doc.rect(0, 0, 220, 35, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.text('Reporte de Actividades de Recolección', 15, 22);
    
    // Información
    doc.setTextColor(50, 50, 50);
    doc.setFontSize(10);
    doc.text(`Reciclador: ${user.nombres} ${user.apellidos}`, 15, 45);
    doc.text(`Rango de Fechas: ${reportFilter.startDate} al ${reportFilter.endDate}`, 15, 51);
    doc.text(`Generado el: ${new Date().toLocaleString()}`, 15, 57);
    
    // Estadísticas
    const totalCollected = filtered.reduce((sum, a) => sum + a.quantityCollected, 0);
    const totalActivities = filtered.length;
    doc.setFontSize(11);
    doc.setTextColor(16, 185, 129);
    doc.text(`Total de Recolecciones: ${totalActivities}`, 15, 67);
    doc.text(`Cantidad Total Recolectada: ${totalCollected.toFixed(1)} kg`, 15, 73);
    
    // Tabla
    const tableData = filtered.map((a, index) => [
      index + 1,
      a.quantityCollected.toFixed(1),
      a.route || 'No especificada',
      a.notes || 'Sin notas',
      new Date(a.collectionDate || a.createdAt).toLocaleDateString(),
      a.status || 'Completada'
    ]);

    autoTable(doc, {
      startY: 80,
      head: [['#', 'Cantidad (kg)', 'Ruta', 'Notas', 'Fecha', 'Estado']],
      body: tableData,
      headStyles: { fillColor: [16, 185, 129], textColor: [255, 255, 255] },
      bodyStyles: { textColor: [50, 50, 50] },
      alternateRowStyles: { fillColor: [240, 245, 250] },
      theme: 'striped',
      margin: { left: 15, right: 15 }
    });

    addDailyWeightSummary(
      doc,
      filtered,
      (item) => item.collectionDate || item.createdAt,
      (item) => item.quantityCollected
    );

    if (savePdfDocument(doc, `Reporte_Actividades_${reportFilter.startDate}_a_${reportFilter.endDate}.pdf`)) {
      showAlert('success', 'Reporte descargado exitosamente.');
    }
  }; 

  return (
    <div>
      {/* Encabezado Principal */}
      <header className="nav-header">
        <div className="container nav-container">
          <div className="brand">
            <Leaf size={28} className="text-primary" />
            <span>ReciclaYa</span>
          </div>
          {user && (
            <div className="nav-links">
              <span className="nav-user">
                {user.nombres} {user.apellidos} ({user.role})
              </span>
              <button onClick={handleLogout} className="btn btn-secondary btn-sm" style={{ padding: '8px 16px' }}>
                <LogOut size={16} />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="container">
        {/* Banner de alertas */}
        {alert.message && (
          <div className={`alert-banner alert-banner-${alert.type}`} style={{ marginTop: '20px' }}>
            {alert.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle size={20} />}
            <span>{alert.message}</span>
          </div>
        )}

        {!user ? (
          /* --- SECCION AUTENTICACION --- */
          <div className="auth-wrapper glass-panel">
            <div className="auth-logo">
              <Leaf size={48} className="text-primary" style={{ color: 'var(--primary)' }} />
              <h2>{authMode === 'login' ? 'Iniciar Sesión' : 'Registrar Cuenta'}</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                {authMode === 'login' 
                  ? 'Gestiona y programa la recolección de tus materiales reciclables.' 
                  : 'Únete a nuestra comunidad y ayuda a salvar el planeta.'}
              </p>
            </div>

            {authMode === 'login' ? (
              /* FORMULARIO LOGIN */
              <form onSubmit={handleLoginSubmit}>
                <div className="form-group">
                  <label htmlFor="login-email">Correo Electrónico</label>
                  <input 
                    id="login-email"
                    type="email" 
                    className="form-control" 
                    placeholder="ejemplo@correo.com"
                    required
                    value={authForm.correo}
                    onChange={(e) => setAuthForm({ ...authForm, correo: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="login-password">Contraseña</label>
                  <input 
                    id="login-password"
                    type="password" 
                    className="form-control" 
                    placeholder="••••••••••••"
                    required
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  />
                </div>

                {/* Ley 1581 en Login */}
                <div className="terms-panel">
                  <strong>Ley de Protección de Datos Personales (Ley 1581 de 2012):</strong> Al ingresar a la plataforma confirmas que aceptas los términos y condiciones de tratamiento de datos personales para la gestión logística del servicio de recolección de reciclaje.
                </div>

                <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '8px' }}>
                  Ingresar
                </button>
                
                <p style={{ textAlign: 'center', marginTop: '16px', fontSize: '0.9rem' }}>
                  ¿No tienes una cuenta?{' '}
                  <span 
                    onClick={() => { setAuthMode('register'); setAuthForm({ ...authForm, password: '' }); }}
                    style={{ color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Regístrate aquí
                  </span>
                </p>
              </form>
            ) : (
              /* FORMULARIO REGISTRO */
              <form onSubmit={handleRegisterSubmit}>
                <div className="form-group">
                  <label htmlFor="reg-id">Número de Identificación (ID)</label>
                  <input 
                    id="reg-id"
                    type="text" 
                    className="form-control" 
                    placeholder="Cédula o ID"
                    required
                    value={authForm.id}
                    onChange={(e) => setAuthForm({ ...authForm, id: e.target.value })}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label htmlFor="reg-nombres">Nombres</label>
                    <input 
                      id="reg-nombres"
                      type="text" 
                      className="form-control" 
                      placeholder="Juan"
                      required
                      value={authForm.nombres}
                      onChange={(e) => setAuthForm({ ...authForm, nombres: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="reg-apellidos">Apellidos</label>
                    <input 
                      id="reg-apellidos"
                      type="text" 
                      className="form-control" 
                      placeholder="Pérez"
                      required
                      value={authForm.apellidos}
                      onChange={(e) => setAuthForm({ ...authForm, apellidos: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label htmlFor="reg-email">Correo Electrónico</label>
                  <input 
                    id="reg-email"
                    type="email" 
                    className="form-control" 
                    placeholder="ejemplo@correo.com"
                    required
                    value={authForm.correo}
                    onChange={(e) => setAuthForm({ ...authForm, correo: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="reg-password">Contraseña (Mínimo 12 caracteres)</label>
                  <input 
                    id="reg-password"
                    type="password" 
                    className="form-control" 
                    placeholder="••••••••••••"
                    required
                    minLength={12}
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="reg-role">Rol de Usuario</label>
                  <select 
                    id="reg-role"
                    className="form-control"
                    value={authForm.role}
                    onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}
                  >
                    <option value="Hogar">Hogar (Ciudadano)</option>
                    <option value="Reciclador">Reciclador de Oficio</option>
                    <option value="Administrador Local">Administrador Local</option>
                  </select>
                </div>

                {/* Ley 1581 de 2012 Tratamiento de Datos */}
                <div className="form-group">
                  <label>Tratamiento de Datos Personales</label>
                  <div className="terms-panel">
                    <strong>POLÍTICA DE TRATAMIENTO DE DATOS PERSONALES - LEY 1581 DE 2012:</strong> En cumplimiento de las disposiciones de la Ley 1581 de 2012 y su decreto reglamentario, le informamos que los datos suministrados en este formulario serán tratados con el fin exclusivo de coordinar y programar las rutas de recolección de materiales aprovechables, enviar alertas de disponibilidad de residuos a recicladores registrados, y consolidar estadísticas de aprovechamiento ambiental para administración local. La información de dirección, nombres e identificación es obligatoria para garantizar el servicio. En cualquier momento podrá ejercer sus derechos de conocer, actualizar y rectificar sus datos personales.
                  </div>
                  <label className="checkbox-label">
                    <input 
                      type="checkbox" 
                      required
                      checked={authForm.acceptedDataPolicy}
                      onChange={(e) => setAuthForm({ ...authForm, acceptedDataPolicy: e.target.checked })}
                    />
                    <span>Acepto y autorizo el tratamiento de mis datos conforme a la Ley 1581 de 2012.</span>
                  </label>
                </div>

                <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '8px' }}>
                  Registrarse
                </button>
                
                <p style={{ textAlign: 'center', marginTop: '16px', fontSize: '0.9rem' }}>
                  ¿Ya tienes una cuenta?{' '}
                  <span 
                    onClick={() => setAuthMode('login')}
                    style={{ color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Inicia Sesión aquí
                  </span>
                </p>
              </form>
            )}
          </div>
        ) : (
          /* --- SECCION DASHBOARD AUTENTICADO --- */
          <div className="dashboard-grid">
            
            {/* BARRA LATERAL DE NAVEGACION POR ROL */}
            <aside className="dashboard-sidebar">
              {user.role === 'Hogar' && (
                <>
                  <button 
                    onClick={() => setActiveTab('register-material')} 
                    className={`sidebar-btn ${activeTab === 'register-material' ? 'active' : ''}`}
                  >
                    <PlusCircle size={20} />
                    <span>Registrar Material</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('history')} 
                    className={`sidebar-btn ${activeTab === 'history' ? 'active' : ''}`}
                  >
                    <FileText size={20} />
                    <span>Mis Recolecciones</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('reports')} 
                    className={`sidebar-btn ${activeTab === 'reports' ? 'active' : ''}`}
                  >
                    <Download size={20} />
                    <span>Descargar Reportes</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('guides')} 
                    className={`sidebar-btn ${activeTab === 'guides' ? 'active' : ''}`}
                  >
                    <BookOpen size={20} />
                    <span>Guía de Clasificación</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('notifications')} 
                    className={`sidebar-btn ${activeTab === 'notifications' ? 'active' : ''}`}
                  >
                    <Bell size={20} />
                    <span>Horarios y Eventos</span>
                  </button>
                </>
              )}

              {user.role === 'Reciclador' && (
                <>
                  <button 
                    onClick={() => setActiveTab('alerts')} 
                    className={`sidebar-btn ${activeTab === 'alerts' ? 'active' : ''}`}
                  >
                    <AlertTriangle size={20} />
                    <span>Alertas Disponibles</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('register-activity')} 
                    className={`sidebar-btn ${activeTab === 'register-activity' ? 'active' : ''}`}
                  >
                    <PlusCircle size={20} />
                    <span>Registrar Actividad</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('activities')} 
                    className={`sidebar-btn ${activeTab === 'activities' ? 'active' : ''}`}
                  >
                    <FileText size={20} />
                    <span>Mis Recolecciones</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('reports')} 
                    className={`sidebar-btn ${activeTab === 'reports' ? 'active' : ''}`}
                  >
                    <Download size={20} />
                    <span>Descargar Reportes</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('notifications')} 
                    className={`sidebar-btn ${activeTab === 'notifications' ? 'active' : ''}`}
                  >
                    <Bell size={20} />
                    <span>Horarios y Eventos</span>
                  </button>
                </>
              )}

              {user.role === 'Administrador' && (
                <>
                  <button 
                    onClick={() => setActiveTab('users')} 
                    className={`sidebar-btn ${activeTab === 'users' ? 'active' : ''}`}
                  >
                    <Users size={20} />
                    <span>Gestión de Usuarios</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('assignments')} 
                    className={`sidebar-btn ${activeTab === 'assignments' ? 'active' : ''}`}
                  >
                    <Calendar size={20} />
                    <span>Asignar Recolecciones</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('reports')} 
                    className={`sidebar-btn ${activeTab === 'reports' ? 'active' : ''}`}
                  >
                    <FileText size={20} />
                    <span>Reportes y PDF</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('events')} 
                    className={`sidebar-btn ${activeTab === 'events' ? 'active' : ''}`}
                  >
                    <Bell size={20} />
                    <span>Programar Eventos</span>
                  </button>
                </>
              )}

              {user.role === 'Administrador Local' && (
                <>
                  <button 
                    onClick={() => setActiveTab('reports')} 
                    className={`sidebar-btn ${activeTab === 'reports' ? 'active' : ''}`}
                  >
                    <FileText size={20} />
                    <span>Panel Local</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('notifications')} 
                    className={`sidebar-btn ${activeTab === 'notifications' ? 'active' : ''}`}
                  >
                    <Bell size={20} />
                    <span>Notificaciones</span>
                  </button>
                </>
              )}
            </aside>

            {/* CONTENIDO PRINCIPAL DEL DASHBOARD */}
            <section className="glass-panel" style={{ background: 'white' }}>
              
              {/* === HOGAR: REGISTRAR MATERIAL === */}
              {user.role === 'Hogar' && activeTab === 'register-material' && (
                <div>
                  <h3>Registrar Información de Reciclaje</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.95rem' }}>
                    Registra el tipo y cantidad aproximada de tus materiales reciclables para programar su recogida.
                  </p>
                  
                  <form onSubmit={handleMaterialSubmit}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                      <div className="form-group">
                        <label htmlFor="mat-type">Tipo de Material</label>
                        <select 
                          id="mat-type"
                          className="form-control"
                          value={materialForm.materialType}
                          onChange={(e) => setMaterialForm({ ...materialForm, materialType: e.target.value })}
                        >
                          {MATERIAL_TYPES
                            .filter(type => !['orgánico', 'organico'].includes(type.toLowerCase()))
                            .map(type => {
                              const lower = type.toLowerCase();
                              const normalized = (lower.includes('caja') || lower.includes('carton')) ? 'Cartón' : type;
                              return (
                                <option key={type} value={normalized}>{normalized}</option>
                              );
                            })}
                        </select>
                      </div>

                      <div className="form-group">
                        <label htmlFor="mat-qty">Peso Aproximado (kg, 1 decimal)</label>
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          <input 
                            id="mat-qty"
                            type="number" 
                            step="0.1"
                            min="0.1"
                            placeholder="Ej. 2.5" 
                            className="form-control"
                            required
                            value={materialForm.quantity}
                            onChange={(e) => setMaterialForm({ ...materialForm, quantity: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="form-group">
                      <label htmlFor="mat-address">Dirección de Recolección</label>
                      <div style={{ position: 'relative' }}>
                        <input 
                          id="mat-address"
                          type="text" 
                          placeholder="Calle, Carrera, Barrio y Apto/Casa" 
                          className="form-control"
                          required
                          value={materialForm.address}
                          onChange={(e) => setMaterialForm({ ...materialForm, address: e.target.value })}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                      <div className="form-group">
                        <label htmlFor="mat-date">Fecha Sugerida de Recolección</label>
                        <input 
                          id="mat-date"
                          type="date" 
                          className="form-control"
                          required
                          value={materialForm.collectionDate}
                          onChange={(e) => setMaterialForm({ ...materialForm, collectionDate: e.target.value })}
                        />
                      </div>

                      <div className="form-group">
                        <label htmlFor="mat-time">Hora Militar Estándar</label>
                        <select 
                          id="mat-time"
                          className="form-control"
                          value={materialForm.collectionTime}
                          onChange={(e) => setMaterialForm({ ...materialForm, collectionTime: e.target.value })}
                        >
                          {MILITARY_HOURS.map(hour => (
                            <option key={hour} value={hour}>{hour}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="form-group">
                      <label htmlFor="mat-desc">Descripción o Detalles del Material (Opcional)</label>
                      <textarea 
                        id="mat-desc"
                        rows="3" 
                        placeholder="Ej: Material limpio y seco en bolsa blanca en la portería." 
                        className="form-control"
                        value={materialForm.description}
                        onChange={(e) => setMaterialForm({ ...materialForm, description: e.target.value })}
                      ></textarea>
                    </div>

                    <button type="submit" className="btn btn-primary">
                      <PlusCircle size={20} />
                      <span>Programar Recolección</span>
                    </button>
                  </form>
                </div>
              )}

              {/* === HOGAR: MIS RECOLECCIONES === */}
              {user.role === 'Hogar' && activeTab === 'history' && (
                <div>
                  <h3>Mis Solicitudes de Recolección</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '20px', fontSize: '0.95rem' }}>
                    Historial de materiales reportados para recolección y su estado actual.
                  </p>

                  {materials.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-light)' }}>
                      No tienes materiales registrados aún.
                    </div>
                  ) : (
                    <div className="table-wrapper">
                      <table className="custom-table">
                        <thead>
                          <tr>
                            <th>Fecha Registro</th>
                            <th>Tipo Material</th>
                            <th>Cantidad</th>
                            <th>Dirección</th>
                            <th>Fecha Programada</th>
                            <th>Hora Sugerida</th>
                            <th>Estado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {materials.map(m => (
                            <tr key={m._id}>
                              <td>{new Date(m.createdAt).toLocaleDateString()}</td>
                              <td><strong>{m.materialType}</strong></td>
                              <td>{m.quantity.toFixed(1)} kg</td>
                              <td>{m.address}</td>
                              <td>{new Date(m.collectionSchedule).toLocaleDateString()}</td>
                              <td>{m.collectionTime}</td>
                              <td>
                                <span className={`badge badge-${m.status.toLowerCase()}`}>
                                  {m.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* === HOGAR: DESCARGAR REPORTES === */}
              {user.role === 'Hogar' && activeTab === 'reports' && (
                <div>
                  <h3>Mis Reportes de Recolecciones</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.95rem' }}>
                    Descarga un reporte detallado de tus recolecciones filtrando por fecha. El reporte se genera en formato PDF.
                  </p>

                  <div className="glass-panel" style={{ background: '#f8fafc', padding: '24px', maxWidth: '600px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
                      <div className="form-group">
                        <label htmlFor="rep-start-hogar">Fecha de Inicio</label>
                        <input 
                          id="rep-start-hogar"
                          type="date" 
                          className="form-control"
                          value={reportFilter.startDate}
                          onChange={(e) => setReportFilter({ ...reportFilter, startDate: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="rep-end-hogar">Fecha de Fin</label>
                        <input 
                          id="rep-end-hogar"
                          type="date" 
                          className="form-control"
                          value={reportFilter.endDate}
                          onChange={(e) => setReportFilter({ ...reportFilter, endDate: e.target.value })}
                        />
                      </div>
                    </div>

                    {materials.length === 0 ? (
                      <div style={{ padding: '20px', background: '#fff9e6', border: '1px solid #fcd34d', borderRadius: '8px', color: '#b45309', fontSize: '0.9rem' }}>
                        <strong>No tienes recolecciones registradas.</strong> Para generar un reporte, primero debes registrar materiales.
                      </div>
                    ) : (
                      <button 
                        type="button"
                        onClick={handleGeneratePDFReportHogar} 
                        className="btn btn-primary"
                        style={{ marginTop: '8px', width: '100%' }}
                      >
                        <Download size={20} />
                        <span>Generar y Descargar Reporte PDF</span>
                      </button>
                    )}
                  </div>

                  {materials.length > 0 && (
                    <div style={{ marginTop: '32px' }}>
                      <h4 style={{ marginBottom: '16px', color: 'var(--primary-dark)' }}>Información Disponible para Reportes</h4>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                        <div className="glass-panel" style={{ background: '#f0fdf4', padding: '16px', borderLeft: '4px solid var(--primary)' }}>
                          <p style={{ fontSize: '0.9rem', margin: '0' }}>
                            <strong>Total de Recolecciones:</strong> {materials.length}
                          </p>
                        </div>
                        <div className="glass-panel" style={{ background: '#f0fdf4', padding: '16px', borderLeft: '4px solid var(--primary)' }}>
                          <p style={{ fontSize: '0.9rem', margin: '0' }}>
                            <strong>Peso Total Registrado:</strong> {materials.reduce((sum, m) => sum + m.quantity, 0).toFixed(1)} kg
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* === TODOS: GUÍAS DE CLASIFICACIÓN === */}
              {activeTab === 'guides' && (
                <div>
                  <h3>Guías de Clasificación de Residuos</h3>
                  
                  <div className="terms-panel" style={{ background: '#f0fdf4', borderLeft: '4px solid var(--primary)', maxHeight: 'none', marginBottom: '24px', fontSize: '0.85rem' }}>
                    <strong>MARCO LEGAL - DECRETO 1077 DE 2015:</strong>
                    <p style={{ marginTop: '6px', fontStyle: 'italic' }}>
                      "La separación de residuos aprovechables se realiza como parte de la actividad de aprovechamiento que es complementaria al servicio público de aseo y que, de manera integral, incluye la recolección de residuos aprovechables, el transporte hasta las estaciones de clasificación y aprovechamiento, y su clasificación y pesaje (Decreto 1077 de 2015)."
                    </p>
                  </div>

                  <div className="guides-grid">
                    <div className="guide-card guide-header-white">
                      <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary-dark)' }}>
                        <span style={{ padding: '6px', background: '#ecfdf5', borderRadius: '50%', color: 'var(--primary)' }}>✔</span>
                        Residuos Aprovechables
                      </h4>
                      <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                        Deben entregarse <strong>limpios y secos</strong> en <strong>bolsa blanca</strong> preferiblemente:
                      </p>
                      <ul style={{ paddingLeft: '20px', fontSize: '0.9rem', lineHeight: '1.6' }}>
                        <li><strong>Papel y Cartón:</strong> Libretas, periódicos, cartón.</li>
                        <li><strong>Plástico:</strong> Botellas de bebidas, envases.</li>
                        <li><strong>Vidrio:</strong> Botellas de botellones, tarros.</li>
                        <li><strong>Textiles:</strong> Ropa limpia en desuso.</li>
                        <li><strong>Metales:</strong> Latas de aluminio y conserva.</li>
                      </ul>
                    </div>

                    <div className="guide-card guide-header-black">
                      <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#1e293b' }}>
                        <span style={{ padding: '6px', background: '#f1f5f9', borderRadius: '50%', color: '#64748b' }}>✘</span>
                        Residuos Orgánicos y No Aprovechables
                      </h4>
                      <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                        Deben desecharse en <strong>bolsa negra</strong>:
                      </p>
                      <ul style={{ paddingLeft: '20px', fontSize: '0.9rem', lineHeight: '1.6' }}>
                        <li><strong>Residuos de comida:</strong> Sobras de alimentos, cáscaras.</li>
                        <li><strong>Papel higiénico:</strong> Servilletas usadas, pañales.</li>
                        <li><strong>Residuos de barrido:</strong> Polvo de la casa, colillas.</li>
                        <li>Empaques metalizados o sucios con grasa.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* === TODOS: HORARIOS Y EVENTOS (NOTIFICACIONES) === */}
              {activeTab === 'notifications' && (
                <div>
                  <h3>Campañas y Horarios Especiales</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.95rem' }}>
                    Infórmate sobre cambios en horarios de recolección y campañas de reciclaje comunitario.
                  </p>

                  {events.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-light)' }}>
                      No hay eventos ni notificaciones programadas en este momento.
                    </div>
                  ) : (
                    <div>
                      {events.map(ev => {
                        const isConfirmed = ev.confirmedUsers?.includes(user._id);
                        return (
                          <div 
                            key={ev._id} 
                            className={`event-item ${isConfirmed ? 'event-item-confirmed' : ''}`}
                          >
                            <div>
                              <strong style={{ fontSize: '1rem', color: isConfirmed ? 'var(--text-muted)' : 'var(--primary-dark)' }}>
                                {ev.title} ({ev.eventType})
                              </strong>
                              <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                                {ev.description}
                              </p>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>
                                Fecha Programada: {new Date(ev.scheduledDate).toLocaleDateString()}
                              </span>
                            </div>
                            <div>
                              {isConfirmed ? (
                                <span className="badge badge-collected" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <Check size={12} /> Recibido
                                </span>
                              ) : (
                                <button 
                                  onClick={() => handleConfirmEvent(ev._id)} 
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                                >
                                  Confirmar Lectura
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* === RECICLADOR: ALERTAS DISPONIBLES === */}
              {user.role === 'Reciclador' && activeTab === 'alerts' && (
                <div>
                  <h3>Alertas de Materiales Asignados</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.95rem' }}>
                    Residuos aprovechables asignados para tu recolección.
                  </p>

                  {availableAlerts.length > 0 && (
                    <div style={{ marginBottom: '16px' }}>
                      <h4>Alertas Disponibles</h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {availableAlerts.map(av => (
                          <div key={av._id} className="glass-panel" style={{ background: '#fff7ed', padding: '12px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <div>
                                <strong style={{ fontSize: '1rem' }}>{av.material?.materialType} - {av.material?.quantity?.toFixed(1)} kg</strong>
                                <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                                  <MapPin size={14} /> {av.material?.address} — {new Date(av.material?.collectionSchedule).toLocaleDateString()} {av.material?.collectionTime}
                                </div>
                              </div>
                              <div>
                                <button 
                                  onClick={() => handleClaimAlert(av._id)} 
                                  className="btn btn-primary btn-sm"
                                  disabled={claimingIds.includes(av._id)}
                                >
                                  {claimingIds.includes(av._id) ? 'Tomando...' : 'Tomar Alerta'}
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {alerts.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-light)' }}>
                      No tienes alertas de recolección asignadas en este momento.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                      {alerts.map(a => (
                        <div key={a._id} className="glass-panel" style={{ background: '#f8fafc', padding: '20px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                            <div>
                              <strong style={{ fontSize: '1.1rem' }}>
                                {a.material?.materialType} - {a.material?.quantity.toFixed(1)} kg
                              </strong>
                              <p style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                                <MapPin size={16} /> Dirección: {a.material?.address}
                              </p>
                              <p style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                                <Clock size={16} /> Programado: {new Date(a.material?.collectionSchedule).toLocaleDateString()} a las {a.material?.collectionTime}
                              </p>
                              {a.material?.description && (
                                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', background: 'white', padding: '8px', border: '1px solid var(--border)', borderRadius: '4px', marginTop: '8px' }}>
                                  <em>Nota Hogar:</em> {a.material.description}
                                </p>
                              )}
                              {a.feedback && (
                                <p style={{ fontSize: '0.85rem', color: 'var(--info)', marginTop: '8px' }}>
                                  <strong>Tu Comentario:</strong> {a.feedback}
                                </p>
                              )}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '160px' }}>
                              <span className={`badge badge-${a.status === 'Confirmada' ? 'collected' : 'pending'}`} style={{ textAlign: 'center', justifyContent: 'center' }}>
                                Alerta: {a.status}
                              </span>

                              {a.status !== 'Confirmada' ? (
                                <button 
                                  onClick={() => handleConfirmAlert(a._id)} 
                                  className="btn btn-primary btn-sm"
                                  style={{ padding: '8px' }}
                                >
                                  Confirmar Alerta
                                </button>
                              ) : (
                                <button 
                                  onClick={() => handleQuickRegisterActivity(a)} 
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '8px', borderColor: 'var(--primary)', color: 'var(--primary)' }}
                                >
                                  Registrar Recogida
                                </button>
                              )}

                              {a.status === 'Confirmada' && !a.feedback && (
                                <form onSubmit={handleFeedbackSubmit} style={{ marginTop: '8px' }}>
                                  <input 
                                    type="text" 
                                    placeholder="Sugerencias/Retroalimentación..." 
                                    className="form-control"
                                    style={{ padding: '6px', fontSize: '0.8rem' }}
                                    value={feedbackState.alertId === a._id ? feedbackState.feedbackText : ''}
                                    onChange={(e) => setFeedbackState({ alertId: a._id, feedbackText: e.target.value })}
                                  />
                                  <button 
                                    type="submit" 
                                    onClick={() => setFeedbackState({ ...feedbackState, alertId: a._id })}
                                    className="btn btn-secondary btn-sm"
                                    style={{ width: '100%', padding: '4px', fontSize: '0.75rem', marginTop: '4px' }}
                                  >
                                    Enviar Feedback
                                  </button>
                                </form>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* === RECICLADOR: REGISTRAR ACTIVIDAD === */}
              {user.role === 'Reciclador' && activeTab === 'register-activity' && (
                <div>
                  <h3>Registrar Actividad de Recolección</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.95rem' }}>
                    Documenta tus rutas de recolección cubiertas y la cantidad recolectada.
                  </p>

                  <form onSubmit={handleActivitySubmit}>
                    {activityForm.alertId && (
                      <div className="alert-banner alert-banner-info" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Esta recolección está vinculada a una Alerta Activa.</span>
                        <button type="button" onClick={() => setActivityForm({ ...activityForm, alertId: '' })} style={{ background: 'none', border: 'none', color: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}>Desvincular</button>
                      </div>
                    )}
                    <div className="form-group">
                      <label htmlFor="act-qty">Cantidad Total Recogida (kg)</label>
                      <input 
                        id="act-qty"
                        type="number" 
                        step="0.1" 
                        min="0.1"
                        placeholder="Ej. 15.5" 
                        className="form-control"
                        required
                        value={activityForm.quantityCollected}
                        onChange={(e) => setActivityForm({ ...activityForm, quantityCollected: e.target.value })}
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="act-route">Ruta Cubierta (Sólo texto sin caracteres especiales)</label>
                      <input 
                        id="act-route"
                        type="text" 
                        placeholder="Ej: Ruta Carrera 15 - Zona Residencial Norte" 
                        className="form-control"
                        required
                        value={activityForm.route}
                        onChange={(e) => setActivityForm({ ...activityForm, route: e.target.value })}
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="act-notes">Notas Adicionales (Opcional)</label>
                      <textarea 
                        id="act-notes"
                        rows="3" 
                        placeholder="Ej: Recolección exitosa, vecinos colaboraron bastante en la clasificación." 
                        className="form-control"
                        value={activityForm.notes}
                        onChange={(e) => setActivityForm({ ...activityForm, notes: e.target.value })}
                      ></textarea>
                    </div>

                    <button type="submit" className="btn btn-primary">
                      <CheckCircle size={20} />
                      <span>Registrar Actividad</span>
                    </button>
                  </form>
                </div>
              )}

              {/* === RECICLADOR: HISTORIAL DE ACTIVIDADES === */}
              {user.role === 'Reciclador' && activeTab === 'activities' && (
                <div>
                  <h3>Mis Actividades de Recolección</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '20px', fontSize: '0.95rem' }}>
                    Registro de recolecciones exitosas y rutas cubiertas.
                  </p>

                  {activities.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-light)' }}>
                      No tienes actividades registradas aún.
                    </div>
                  ) : (
                    <div className="table-wrapper">
                      <table className="custom-table">
                        <thead>
                          <tr>
                            <th>Fecha</th>
                            <th>Cantidad Recogida</th>
                            <th>Ruta</th>
                            <th>Notas</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activities.map(act => (
                            <tr key={act._id}>
                              <td>{new Date(act.createdAt).toLocaleDateString()}</td>
                              <td><strong>{act.quantityCollected} kg</strong></td>
                              <td>{act.route}</td>
                              <td>{act.notes || 'Ninguna'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* === RECICLADOR: DESCARGAR REPORTES === */}
              {user.role === 'Reciclador' && activeTab === 'reports' && (
                <div>
                  <h3>Mis Reportes de Recolecciones</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.95rem' }}>
                    Descarga un reporte detallado de tus actividades de recolección filtrando por fecha. El reporte se genera en formato PDF.
                  </p>

                  <div className="glass-panel" style={{ background: '#f8fafc', padding: '24px', maxWidth: '600px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
                      <div className="form-group">
                        <label htmlFor="rep-start-reciclador">Fecha de Inicio</label>
                        <input 
                          id="rep-start-reciclador"
                          type="date" 
                          className="form-control"
                          value={reportFilter.startDate}
                          onChange={(e) => setReportFilter({ ...reportFilter, startDate: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="rep-end-reciclador">Fecha de Fin</label>
                        <input 
                          id="rep-end-reciclador"
                          type="date" 
                          className="form-control"
                          value={reportFilter.endDate}
                          onChange={(e) => setReportFilter({ ...reportFilter, endDate: e.target.value })}
                        />
                      </div>
                    </div>

                    {activities.length === 0 ? (
                      <div style={{ padding: '20px', background: '#fff9e6', border: '1px solid #fcd34d', borderRadius: '8px', color: '#b45309', fontSize: '0.9rem' }}>
                        <strong>No tienes actividades registradas.</strong> Para generar un reporte, primero debes registrar actividades de recolección.
                      </div>
                    ) : (
                      <button 
                        type="button"
                        onClick={handleGeneratePDFReportReciclador} 
                        className="btn btn-primary"
                        style={{ marginTop: '8px', width: '100%' }}
                      >
                        <Download size={20} />
                        <span>Generar y Descargar Reporte PDF</span>
                      </button>
                    )}
                  </div>

                  {activities.length > 0 && (
                    <div style={{ marginTop: '32px' }}>
                      <h4 style={{ marginBottom: '16px', color: 'var(--primary-dark)' }}>Información Disponible para Reportes</h4>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                        <div className="glass-panel" style={{ background: '#f0fdf4', padding: '16px', borderLeft: '4px solid var(--primary)' }}>
                          <p style={{ fontSize: '0.9rem', margin: '0' }}>
                            <strong>Total de Recolecciones:</strong> {activities.length}
                          </p>
                        </div>
                        <div className="glass-panel" style={{ background: '#f0fdf4', padding: '16px', borderLeft: '4px solid var(--primary)' }}>
                          <p style={{ fontSize: '0.9rem', margin: '0' }}>
                            <strong>Cantidad Total Recolectada:</strong> {activities.reduce((sum, a) => sum + a.quantityCollected, 0).toFixed(1)} kg
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* === ADMIN: GESTIÓN DE USUARIOS === */}
              {user.role === 'Administrador' && activeTab === 'users' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                    <div>
                      <h3>Gestión de Usuarios</h3>
                      <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Crear, modificar y desactivar cuentas de usuario.</p>
                    </div>
                    <button 
                      onClick={() => {
                        setUserForm({ userId: '', id: '', nombres: '', apellidos: '', correo: '', password: '', role: 'Hogar', isActive: true });
                        setIsUserModalOpen(true);
                      }} 
                      className="btn btn-primary"
                    >
                      <UserPlus size={20} />
                      <span>Nuevo Usuario</span>
                    </button>
                  </div>

                  <div className="table-wrapper">
                    <table className="custom-table">
                      <thead>
                        <tr>
                          <th>Identificación</th>
                          <th>Nombres y Apellidos</th>
                          <th>Correo</th>
                          <th>Rol</th>
                          <th>Estado</th>
                          <th>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {usersList.map(u => (
                          <tr key={u._id}>
                            <td>{u.documentId}</td>
                            <td><strong>{u.firstName} {u.lastName}</strong></td>
                            <td>{u.email}</td>
                            <td>{u.role}</td>
                            <td>
                              <span className={`badge ${u.isActive ? 'badge-collected' : 'badge-cancelled'}`}>
                                {u.isActive ? 'Activo' : 'Inactivo'}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '8px' }}>
                                <button 
                                  onClick={() => {
                                    setUserForm({
                                      userId: u._id,
                                      id: u.documentId,
                                      nombres: u.firstName,
                                      apellidos: u.lastName,
                                      correo: u.email,
                                      password: '',
                                      role: u.role,
                                      isActive: u.isActive
                                    });
                                    setIsUserModalOpen(true);
                                  }} 
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '6px' }}
                                >
                                  <Edit size={14} />
                                </button>
                                <button 
                                  onClick={() => handleDeleteUser(u._id)} 
                                  className="btn btn-danger btn-sm"
                                  style={{ padding: '6px' }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* === ADMIN: ASIGNAR RECOLECCIONES === */}
              {user.role === 'Administrador' && activeTab === 'assignments' && (
                <div>
                  <h3>Asignar Materiales a Recicladores</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '20px', fontSize: '0.95rem' }}>
                    Asigna materiales pendientes reportados por los hogares a los recicladores de oficio para programar su alerta.
                  </p>

                  {materials.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-light)' }}>
                      No hay materiales pendientes de recolección en este momento.
                    </div>
                  ) : (
                    <div className="table-wrapper">
                      <table className="custom-table">
                        <thead>
                          <tr>
                            <th>Hogar</th>
                            <th>Tipo Material</th>
                            <th>Cantidad</th>
                            <th>Dirección</th>
                            <th>Horario Propuesto</th>
                            <th>Asignar Reciclador</th>
                          </tr>
                        </thead>
                        <tbody>
                          {materials.map(m => {
                            // Filtrar recicladores de la lista cargada
                            const recyclers = usersList.filter(u => u.role === 'Reciclador' && u.isActive);
                            return (
                              <tr key={m._id}>
                                <td>
                                  {m.user?.firstName ? `${m.user.firstName} ${m.user.lastName}` : 'Usuario'}
                                  <div style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>ID: {m.user?.documentId}</div>
                                </td>
                                <td><strong>{m.materialType}</strong></td>
                                <td>{m.quantity.toFixed(1)} kg</td>
                                <td>{m.address}</td>
                                <td>{new Date(m.collectionSchedule).toLocaleDateString()} a las {m.collectionTime}</td>
                                <td>
                                  <div style={{ display: 'flex', gap: '8px' }}>
                                    <select 
                                      className="form-control"
                                      style={{ padding: '6px', fontSize: '0.85rem' }}
                                      defaultValue=""
                                      id={`rec-select-${m._id}`}
                                    >
                                      <option value="" disabled>Seleccione reciclador...</option>
                                      {recyclers.map(r => (
                                        <option key={r._id} value={r._id}>{r.firstName} {r.lastName}</option>
                                      ))}
                                    </select>
                                    <button 
                                      onClick={() => {
                                        const select = document.getElementById(`rec-select-${m._id}`);
                                        handleAssignAlert(m._id, select.value);
                                      }}
                                      className="btn btn-primary btn-sm"
                                      style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                                    >
                                      Asignar
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* === ADMIN: REPORTES Y PDF === */}
              {user.role === 'Administrador' && activeTab === 'reports' && (
                <div>
                  <h3>Generación de Reportes</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.95rem' }}>
                    Seleccione un rango de fechas para visualizar la cantidad de materiales ingresados y descargue un reporte automático en PDF.
                  </p>

                  <div className="glass-panel" style={{ background: '#f8fafc', padding: '24px', maxWidth: '600px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                      <div className="form-group">
                        <label htmlFor="rep-start">Fecha de Inicio</label>
                        <input 
                          id="rep-start"
                          type="date" 
                          className="form-control"
                          value={reportFilter.startDate}
                          onChange={(e) => setReportFilter({ ...reportFilter, startDate: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="rep-end">Fecha de Fin</label>
                        <input 
                          id="rep-end"
                          type="date" 
                          className="form-control"
                          value={reportFilter.endDate}
                          onChange={(e) => setReportFilter({ ...reportFilter, endDate: e.target.value })}
                        />
                      </div>
                    </div>

                    <button 
                      type="button"
                      onClick={handleGeneratePDFReport} 
                      className="btn btn-primary"
                      style={{ marginTop: '8px', width: '100%' }}
                    >
                      <Download size={20} />
                      <span>Generar y Descargar Reporte PDF</span>
                    </button>
                  </div>
                </div>
              )}

              {user.role === 'Administrador Local' && activeTab === 'reports' && (
                <div>
                  <h3>Panel Local de Reportes</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.95rem' }}>
                    Elija un módulo para ver los reportes de recolección de hogares o los reportes de recolecciones efectivas de recicladores.
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                    <div className="glass-panel" style={{ background: '#f8fafc', padding: '22px', borderRadius: '14px' }}>
                      <h4 style={{ margin: '0 0 12px', color: 'var(--primary-dark)' }}>Reportes de Recolección Hogar</h4>
                      <p style={{ margin: '0 0 16px', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                        Genera reportes con los materiales reportados por hogares y detalles de recolección.
                      </p>
                      <p style={{ margin: '0 0 8px', fontSize: '0.9rem' }}><strong>{materials.length}</strong> solicitudes de recolección</p>
                      <p style={{ margin: '0 0 16px', fontSize: '0.9rem' }}><strong>{materials.reduce((sum, m) => sum + (m.quantity || 0), 0).toFixed(1)} kg</strong> registrados</p>
                      <button
                        type="button"
                        onClick={handleGeneratePDFReportAdministradorLocalHogar}
                        className="btn btn-primary"
                        style={{ width: '100%' }}
                      >
                        <Download size={18} />
                        <span>Generar Reporte Hogar</span>
                      </button>
                    </div>

                    <div className="glass-panel" style={{ background: '#f8fafc', padding: '22px', borderRadius: '14px' }}>
                      <h4 style={{ margin: '0 0 12px', color: 'var(--primary-dark)' }}>Reportes de Recolecciones Efectivas</h4>
                      <p style={{ margin: '0 0 16px', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                        Genera reportes de actividades cerradas y recolecciones efectivas ejecutadas por recicladores.
                      </p>
                      <p style={{ margin: '0 0 8px', fontSize: '0.9rem' }}><strong>{activities.length}</strong> actividades registradas</p>
                      <p style={{ margin: '0 0 16px', fontSize: '0.9rem' }}><strong>{activities.reduce((sum, a) => sum + (a.quantityCollected || 0), 0).toFixed(1)} kg</strong> recolectados</p>
                      <button
                        type="button"
                        onClick={handleGeneratePDFReportAdministradorLocalEfectivas}
                        className="btn btn-primary"
                        style={{ width: '100%' }}
                      >
                        <Download size={18} />
                        <span>Generar Reporte Efectivas</span>
                      </button>
                    </div>
                  </div>

                  <div className="glass-panel" style={{ background: '#f8fafc', padding: '24px', maxWidth: '600px', marginBottom: '24px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                      <div className="form-group">
                        <label htmlFor="rep-start-local">Fecha de Inicio</label>
                        <input 
                          id="rep-start-local"
                          type="date" 
                          className="form-control"
                          value={reportFilter.startDate}
                          onChange={(e) => setReportFilter({ ...reportFilter, startDate: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="rep-end-local">Fecha de Fin</label>
                        <input 
                          id="rep-end-local"
                          type="date" 
                          className="form-control"
                          value={reportFilter.endDate}
                          onChange={(e) => setReportFilter({ ...reportFilter, endDate: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>

                  {materials.length === 0 && activities.length === 0 ? (
                    <div style={{ padding: '20px', background: '#fff9e6', border: '1px solid #fcd34d', borderRadius: '8px', color: '#b45309', fontSize: '0.9rem' }}>
                      <strong>No hay datos de Hogar ni recolecciones efectivas disponibles en este momento.</strong> Actualice la página o revise nuevamente más tarde.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
                      {materials.length > 0 && (
                        <div className="glass-panel" style={{ background: '#ffffff', padding: '18px', borderRadius: '12px' }}>
                          <h4 style={{ marginBottom: '16px', color: 'var(--primary-dark)' }}>Detalles de Recolección Hogar</h4>
                          <div className="table-wrapper" style={{ overflowX: 'auto' }}>
                            <table className="custom-table">
                              <thead>
                                <tr>
                                  <th>Hogar</th>
                                  <th>Tipo</th>
                                  <th>Cantidad</th>
                                  <th>Dirección</th>
                                  <th>Fecha</th>
                                </tr>
                              </thead>
                              <tbody>
                                {materials.map(m => (
                                  <tr key={m._id}>
                                    <td>{m.user?.firstName ? `${m.user.firstName} ${m.user.lastName}` : 'Hogar'}</td>
                                    <td>{m.materialType}</td>
                                    <td>{(m.quantity || 0).toFixed(1)} kg</td>
                                    <td>{m.address || 'No registrada'}</td>
                                    <td>{new Date(m.collectionSchedule || m.createdAt).toLocaleDateString()}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {activities.length > 0 && (
                        <div className="glass-panel" style={{ background: '#ffffff', padding: '18px', borderRadius: '12px' }}>
                          <h4 style={{ marginBottom: '16px', color: 'var(--primary-dark)' }}>Detalles de Recolecciones Efectivas</h4>
                          <div className="table-wrapper" style={{ overflowX: 'auto' }}>
                            <table className="custom-table">
                              <thead>
                                <tr>
                                  <th>Cantidad</th>
                                  <th>Ruta</th>
                                  <th>Notas</th>
                                  <th>Fecha</th>
                                  <th>Estado</th>
                                </tr>
                              </thead>
                              <tbody>
                                {activities.map(act => (
                                  <tr key={act._id || act.id || act.createdAt}>
                                    <td>{act.quantityCollected ? `${act.quantityCollected.toFixed(1)} kg` : '0.0 kg'}</td>
                                    <td>{act.route || 'No especificada'}</td>
                                    <td>{act.notes || 'Sin notas'}</td>
                                    <td>{new Date(act.collectionDate || act.createdAt).toLocaleDateString()}</td>
                                    <td>{act.status || 'Completada'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* === ADMIN: PROGRAMAR EVENTOS === */}
              {user.role === 'Administrador' && activeTab === 'events' && (
                <div>
                  <h3>Programar Horarios Especiales y Eventos</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.95rem' }}>
                    Notifica a los usuarios hogar y recicladores sobre campañas especiales o cambios en las frecuencias de aseo.
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '32px' }}>
                    <form onSubmit={handleEventSubmit} className="glass-panel" style={{ background: '#f8fafc', padding: '20px' }}>
                      <div className="form-group">
                        <label htmlFor="ev-title">Título del Evento o Notificación</label>
                        <input 
                          id="ev-title"
                          type="text" 
                          placeholder="Ej: Cambio de Frecuencia de Aseo por Festivo" 
                          className="form-control"
                          required
                          value={eventForm.title}
                          onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                        <div className="form-group">
                          <label htmlFor="ev-type">Tipo de Evento</label>
                          <select 
                            id="ev-type"
                            className="form-control"
                            value={eventForm.eventType}
                            onChange={(e) => setEventForm({ ...eventForm, eventType: e.target.value })}
                          >
                            <option value="Horario">Cambio de Horario</option>
                            <option value="Especial">Campaña Especial</option>
                            <option value="Campaña">Campaña de Sensibilización</option>
                          </select>
                        </div>
                        <div className="form-group">
                          <label htmlFor="ev-date">Fecha Programada</label>
                          <input 
                            id="ev-date"
                            type="date" 
                            className="form-control"
                            required
                            value={eventForm.scheduledDate}
                            onChange={(e) => setEventForm({ ...eventForm, scheduledDate: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="form-group">
                        <label htmlFor="ev-desc">Descripción del Evento</label>
                        <textarea 
                          id="ev-desc"
                          rows="3" 
                          placeholder="Detalles sobre el evento o cambio de horario..." 
                          className="form-control"
                          required
                          value={eventForm.description}
                          onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                        ></textarea>
                      </div>

                      <button type="submit" className="btn btn-primary">
                        <Bell size={20} />
                        <span>Publicar y Notificar Evento</span>
                      </button>
                    </form>
                  </div>
                </div>
              )}

            </section>
          </div>
        )}
      </main>

      {/* --- MODAL PARA CREACIÓN / EDICIÓN DE USUARIOS (ADMIN) --- */}
      {isUserModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>{userForm.userId ? 'Editar Usuario' : 'Nuevo Usuario'}</h3>
              <button onClick={() => setIsUserModalOpen(false)} className="modal-close">×</button>
            </div>
            
            <form onSubmit={handleUserFormSubmit}>
              <div className="form-group">
                <label htmlFor="modal-id">Número de Identificación</label>
                <input 
                  id="modal-id"
                  type="text" 
                  className="form-control" 
                  required
                  value={userForm.id}
                  onChange={(e) => setUserForm({ ...userForm, id: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label htmlFor="modal-nombres">Nombres</label>
                  <input 
                    id="modal-nombres"
                    type="text" 
                    className="form-control" 
                    required
                    value={userForm.nombres}
                    onChange={(e) => setUserForm({ ...userForm, nombres: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="modal-apellidos">Apellidos</label>
                  <input 
                    id="modal-apellidos"
                    type="text" 
                    className="form-control" 
                    required
                    value={userForm.apellidos}
                    onChange={(e) => setUserForm({ ...userForm, apellidos: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="modal-email">Correo Electrónico</label>
                <input 
                  id="modal-email"
                  type="email" 
                  className="form-control" 
                  required
                  value={userForm.correo}
                  onChange={(e) => setUserForm({ ...userForm, correo: e.target.value })}
                />
              </div>

              {!userForm.userId && (
                <div className="form-group">
                  <label htmlFor="modal-password">Contraseña (Mínimo 12 caracteres)</label>
                  <input 
                    id="modal-password"
                    type="password" 
                    className="form-control" 
                    required
                    minLength={12}
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  />
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label htmlFor="modal-role">Rol</label>
                  <select 
                    id="modal-role"
                    className="form-control"
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                  >
                    <option value="Hogar">Hogar</option>
                    <option value="Reciclador">Reciclador</option>
                    <option value="Administrador">Administrador</option>
                    <option value="Administrador Local">Administrador Local</option>
                  </select>
                </div>

                {userForm.userId && (
                  <div className="form-group">
                    <label htmlFor="modal-active">Estado</label>
                    <select 
                      id="modal-active"
                      className="form-control"
                      value={userForm.isActive ? 'true' : 'false'}
                      onChange={(e) => setUserForm({ ...userForm, isActive: e.target.value === 'true' })}
                    >
                      <option value="true">Activo</option>
                      <option value="false">Inactivo</option>
                    </select>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '20px' }}>
                <button type="button" onClick={() => setIsUserModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  {userForm.userId ? 'Guardar Cambios' : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pie de página */}
      <footer style={{ marginTop: '80px', borderTop: '1px solid var(--border)', padding: '24px 0', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-light)' }}>
        <p>&copy; {new Date().getFullYear()} ReciclaYa. Todos los derechos reservados. Cumplimiento Ley 1581 de 2012.</p>
      </footer>
    </div>
  );
}

export default App;
