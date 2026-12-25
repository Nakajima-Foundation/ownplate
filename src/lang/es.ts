const data = {
  greeting: "¡Hola mundo!",
  profile: {
    deleteAccount: "Eliminar cuenta",
    deleteAdminAccount: {
      subAccountNotice:
        "Las subcuentas no se pueden eliminar aquí. Pida al administrador de la cuenta principal que retire su subcuenta.",
      interrupted:
        "La eliminación de su cuenta no ha terminado. Pulse «Eliminar cuenta» para reanudarla.",
      failed:
        "La eliminación se detuvo a medias. Pulse «Eliminar cuenta» otra vez para reanudarla.",
      warningScope:
        "Se eliminarán todos sus restaurantes, junto con sus menús y pedidos.",
      warningRestore: "Los datos eliminados no se pueden restaurar.",
      warningOrderHistory:
        "Los pedidos de sus restaurantes también desaparecerán del historial de pedidos de sus clientes.",
      warningStripe:
        "Su cuenta de Stripe no se eliminará. Gestiónela usted mismo.",
      agreeNoLiability:
        "Acepto que el operador no asume ninguna responsabilidad, pase lo que pase",
      agreeNoRestore:
        "Entiendo que los datos eliminados no se pueden recuperar",
      agreeSubAccounts:
        "Entiendo que las subcuentas también se eliminarán y ya no podrán iniciar sesión",
      proceed: "Verificar identidad",
      deleting: "Eliminando la cuenta…",
      deletingRestaurant: "Eliminando el restaurante {current}/{total}…",
      remainingOrders: "Pedidos restantes: {count}",
      keepOpen:
        "No cierre esta página. Si la cierra, puede reanudar la eliminación desde Mi página.",
      completed: "Su cuenta se ha eliminado",
    },
  },
};
export default data;
